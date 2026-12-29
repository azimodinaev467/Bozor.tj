'use client'

import { LOGO_MAX_BYTES, PHOTOS_MAX, productInputSchema, type SellerProduct } from '@bozor/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { BusyButton, UploadProgress } from '@/components/busy'
import { FilePicker } from '@/components/file-picker'
import { LoadError, Loading } from '@/components/query-state'
import { Field, FormError } from '@/features/auth/auth-card'
import { useCategories } from '@/features/sellers/api'
import { shrinkPhoto } from '@/lib/image'
import { field, primary, secondary, surface } from '@/lib/styles'
import { useSaveProduct } from './api'

export function ProductForm({ product, close }: { product: SellerProduct | null; close: () => void }) {
  const categories = useCategories()
  const save = useSaveProduct()
  const [photos, setPhotos] = useState<File[]>([])
  const [photoError, setPhotoError] = useState('')
  const photoField = useRef<HTMLDivElement>(null)
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(productInputSchema),
    defaultValues: {
      title: product?.title ?? '',
      description: product?.description ?? '',
      categoryId: product?.categoryId ?? '',
      price: product?.price.toString() ?? '',
      discount: product?.discount ? String(product.discount) : '',
      stock: product?.stock?.toString() ?? '',
    },
  })
  const { errors } = formState
  if (categories.isPending) return <Loading />
  if (categories.isError) return <LoadError error={categories.error} retry={() => categories.refetch()} />

  const countProblem = () => {
    if (!product && !photos.length) return 'Добавьте хотя бы одно фото'
    if (photos.length > PHOTOS_MAX) return `Не больше ${PHOTOS_MAX} фото`
    return ''
  }
  // Кнопка внизу формы, а поле фото наверху: без прокрутки ошибку можно не заметить.
  const showPhotoProblem = (problem: string) => {
    setPhotoError(problem)
    photoField.current?.scrollIntoView({ block: 'center' })
  }

  const publish = handleSubmit(
    async (data) => {
      const problem = countProblem()
      if (problem) return showPhotoProblem(problem)
      const ready: File[] = []
      for (const photo of photos) ready.push(await shrinkPhoto(photo))
      if (ready.some((photo) => photo.size > LOGO_MAX_BYTES)) return showPhotoProblem('Фото слишком большое. Выберите другое.')
      setPhotoError('')
      save.mutate({ id: product?.id, data, photos: ready }, { onSuccess: close })
    },
    () => setPhotoError(countProblem()),
  )

  return (
    <form noValidate className={`${surface} grid gap-4 p-5`} onSubmit={publish}>
      <h2 className="text-xl font-bold">{product ? 'Изменить товар' : 'Новое объявление'}</h2>
      <div ref={photoField} className="grid gap-2">
        <p className="text-lg font-bold">
          Фото (до {PHOTOS_MAX}){product && ' — новые заменят прежние'}
        </p>
        <FilePicker
          photos={photos}
          max={PHOTOS_MAX}
          locked={save.isPending}
          hint={product ? 'Можно не добавлять: останутся прежние фото.' : 'Нажмите, чтобы добавить фото товара. Нужно хотя бы одно.'}
          onChange={(next) => {
            setPhotos(next.photos)
            setPhotoError('')
          }}
        />
        {photoError && <p className="text-base font-semibold text-danger">{photoError}</p>}
      </div>
      <Field label="Название" error={errors.title?.message} {...register('title')} />
      <label className="grid gap-1 text-sm font-semibold">
        Описание
        <textarea rows={5} className={`${field} py-2`} aria-invalid={Boolean(errors.description)} {...register('description')} />
        {errors.description && <span className="font-normal text-danger">{errors.description.message}</span>}
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Категория
        <select className={field} aria-invalid={Boolean(errors.categoryId)} {...register('categoryId')}>
          <option value="">Выберите</option>
          {categories.data.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.categoryId && <span className="font-normal text-danger">{errors.categoryId.message}</span>}
      </label>
      <Field label="Цена без скидки, смн" inputMode="decimal" error={errors.price?.message} {...register('price')} />
      <Field label="Скидка, % (необязательно)" inputMode="numeric" error={errors.discount?.message} {...register('discount')} />
      <Field label="Остаток, шт. (необязательно)" inputMode="numeric" error={errors.stock?.message} {...register('stock')} />
      <UploadProgress percent={save.percent} />
      <FormError error={save.error} retry={() => save.variables && save.mutate(save.variables, { onSuccess: close })} />
      {(photoError || Object.keys(errors).length > 0) && (
        <p role="alert" className="text-sm text-danger">
          {Object.keys(errors).length > 0 ? 'Проверьте поля, отмеченные красным текстом.' : photoError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <BusyButton className={`${primary} flex-1 sm:flex-none`} busy={save.isPending || formState.isSubmitting}>
          {product ? 'Сохранить' : 'Опубликовать'}
        </BusyButton>
        <button type="button" className={secondary} onClick={close}>
          Отмена
        </button>
      </div>
    </form>
  )
}
