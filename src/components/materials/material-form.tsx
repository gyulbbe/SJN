'use client';

import { pickableKinds, setMaterialKinds, useMaterialKinds } from '@/lib/material-kinds-store';
import { kindBehavior } from '@/lib/material-kinds';
import { useState, useRef, useEffect, type ChangeEvent, type FormEvent } from 'react';
import { getRepositories } from '@/lib/repositories';
import { importImage, makeAsset } from '@/lib/images';
import { ensureListImage } from '@/lib/list-images';
import { getMaterialImageAssetId } from '@/lib/material-images';
import type { BackgroundRemovalResult } from '@/lib/background-removal/types';
import { defaultMaterialPricing, QUOTE_UNIT_LABELS } from '@/lib/quote';
import { packagingCoverage } from '@/lib/material-usage';
import type { MaterialPricing, QuoteUnit } from '@/lib/quote-types';
import { type MaterialKind, type MaterialInput, type MaterialVersion, type Point } from '@/lib/types';
import { checksFrontSymmetry, looksObliqueFront, photoSymmetry } from '@/lib/front-symmetry';
import { AssetImage, useAsset } from './asset-image';
import { ImagePreparer } from './image-preparer';
import { BackgroundRemovalTest } from './background-removal-test';
import { AngleNameSelect } from './angle-name-input';
import { DirectionPhotoPrompts, DirectionPromptCopy, type PromptSource } from './direction-photo-prompts';
import { DirectionPhotoGenerator, type MadePhoto } from './direction-photo-generator';
import {
  isProductDirection,
  isRetiredDirection,
  MAX_PRODUCT_VIEWS,
  nextProductDirection,
  productViewName,
} from '@/lib/product-direction';
import { useAccess } from '@/components/app-provider';
import { useFileDrop } from '@/components/use-file-drop';
import { IMAGE_UPLOAD_ACCEPT, pickImageFiles } from '@/lib/file-drop';
import { useSharedCatalogAdmin } from './shared-access';
import styles from './materials.module.css';
import CatalogSelect from './catalog-select';
import { loadCatalog } from '@/lib/catalog/client';
import {
  RECONSTRUCTION_DEFAULTS,
  reconstructionDefaults,
  type ReconstructionKind,
} from '@/lib/reconstruction/types';
import {
  emptySelection,
  normalizeCatalogName,
  type CatalogData,
  type CatalogSelection,
} from '@/lib/catalog/contract';

/** Textures have no direction: their limit is the stored count (100). */
const MAX_TEXTURES = 100;

const defaults: MaterialInput = {
  name: '',
  brand: '',
  code: '',
  category: 'tile',
  scope: 'shared',
  description: '',
  color: '',
  finish: '',
  widthMm: 600,
  heightMm: 600,
  depthMm: 9,
  usage: 'both',
  installation: 'floor',
  textureAssetIds: [],
  views: [],
  defaultGroutWidth: 2,
  defaultGroutColor: '#d5d1c9',
  defaultPattern: 'grid',
};

/**
 * The size a new material starts at: a tile's, or the standard model's of its kind (a basin on the
 * floor is a pedestal one). A faucet has no standard model and keeps the size it has.
 */
function startingSize(category: MaterialKind, installation: MaterialInput['installation']) {
  if (category === 'tile')
    return { widthMm: defaults.widthMm, heightMm: defaults.heightMm, depthMm: defaults.depthMm };
  if (!(category in RECONSTRUCTION_DEFAULTS)) return undefined;
  const { widthMm, heightMm, depthMm } = reconstructionDefaults(
    category as ReconstructionKind,
    category === 'basin' && installation === 'floor' ? 'pedestal' : undefined,
  );
  return { widthMm, heightMm, depthMm };
}

/**
 * Open issue 13-b: a 정면 photo whose cut-out is far from left-right symmetric looks taken at an angle
 * (front-symmetry.ts). Only told; registration goes on.
 */
function ObliqueFrontHint({ asset }: { asset?: { id: string; blob: Blob } }) {
  const [symmetry, setSymmetry] = useState<{ id: string; value: number | undefined }>();
  useEffect(() => {
    if (!asset) return;
    let alive = true;
    photoSymmetry(asset)
      .then((value) => alive && setSymmetry({ id: asset.id, value }))
      .catch(() => alive && setSymmetry({ id: asset.id, value: undefined }));
    return () => {
      alive = false;
    };
  }, [asset]);
  if (!asset || symmetry?.id !== asset.id) return null;
  // The measured value stays on the card (data-symmetry), told or not.
  return (
    <div data-testid="front-symmetry" data-symmetry={symmetry.value?.toFixed(3) ?? ''}>
      {looksObliqueFront(symmetry.value) && (
        <p
          role="status"
          className="my-2 rounded-md border border-amber-500 bg-amber-50 px-3 py-2 text-sm"
          data-testid="oblique-front-hint"
        >
          사진이 비스듬히 찍힌 것 같아요. 정면에서 찍은 사진을 쓰면 3D에서 옆 제품과의 간격이 더 정확해요.
        </p>
      )}
    </div>
  );
}

function AnchorPicker({
  assetId,
  anchor,
  onChange,
  front = false,
}: {
  assetId: string;
  anchor: Point;
  onChange: (point: Point) => void;
  /** The 정면 photo: told when it looks angled (13-b). */
  front?: boolean;
}) {
  const { asset } = useAsset(assetId);
  return (
    <div>
      {front && <ObliqueFrontHint asset={asset} />}
      <button
        type="button"
        className={`${styles.anchorPicker} ${styles.checkerboard}`}
        style={{ aspectRatio: asset ? `${asset.width}/${asset.height}` : '1' }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          onChange({
            x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
          });
        }}
        aria-label="제품 사진을 눌러 바닥 접점 또는 벽 부착점을 지정"
      >
        <AssetImage assetId={assetId} alt="배치 기준점을 지정할 제품 이미지" />
        <span
          className={styles.anchorDot}
          style={{ left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%` }}
          aria-hidden="true"
        >
          +
        </span>
      </button>
      <div className={styles.anchorValues}>
        <label>
          기준점 X{' '}
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            value={Math.round(anchor.x * 100)}
            onChange={(event) =>
              onChange({ ...anchor, x: Math.max(0, Math.min(1, Number(event.target.value) / 100)) })
            }
          />
          %
        </label>
        <label>
          Y{' '}
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            value={Math.round(anchor.y * 100)}
            onChange={(event) =>
              onChange({ ...anchor, y: Math.max(0, Math.min(1, Number(event.target.value) / 100)) })
            }
          />
          %
        </label>
      </div>
    </div>
  );
}

export function MaterialForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: MaterialVersion;
  onSaved: (version: MaterialVersion) => void;
  onCancel: () => void;
}) {
  const { writable, userId } = useAccess();
  const kinds = useMaterialKinds();
  const serverAdmin = useSharedCatalogAdmin();
  const isAdmin = serverAdmin;
  const retiredCount = initial?.views.filter((view) => isRetiredDirection(view.direction)).length ?? 0;
  const [form, setForm] = useState<MaterialInput>(() =>
    initial
      ? {
          ...initial,
          pricing: { ...(initial.pricing ?? defaultMaterialPricing(initial.category)) },
          textureAssetIds: [...initial.textureAssetIds],
          // A retired 위·아래 photo is not a direction photo; it is left out and the form says so.
          views: structuredClone(initial.views.filter((view) => !isRetiredDirection(view.direction))),
        }
      : {
          ...defaults,
          pricing: defaultMaterialPricing('tile'),
          textureAssetIds: [],
          views: [],
        },
  );
  // A new material's size follows its category until a size is typed (a tile's 600 × 600 × 9 left on
  // a toilet drew a 9 mm deep guide for the AI direction photos). An existing one keeps its size.
  const [sizeTyped, setSizeTyped] = useState(!!initial);
  const [packagingAcknowledged, setPackagingAcknowledged] = useState('');
  // The features to keep, typed for the AI photo prompts only (not part of the material).
  const [promptDetails, setPromptDetails] = useState('');
  const pricing = form.pricing ?? defaultMaterialPricing(form.category);
  const packaging = packagingCoverage(form.widthMm, form.heightMm, pricing);
  const packagingSignature = JSON.stringify([
    form.widthMm,
    form.heightMm,
    pricing.boxCoverageM2,
    pricing.piecesPerBox,
  ]);
  const supportedUnit =
    form.category === 'tile' ? ['m2', 'box', 'piece'].includes(pricing.unit) : pricing.unit === 'piece';
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [error, setError] = useState('');
  const [catalogData, setCatalogData] = useState<CatalogData>();
  const [pendingQueries, setPendingQueries] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let dead = false;
    loadCatalog(userId)
      .then((data) => {
        if (dead) return;
        setCatalogData(data);
        if (data.kinds) setMaterialKinds(data.kinds);
        setForm((current) => {
          const match = (kind: string, value?: string) =>
            data.options.find(
              (o) => o.kind === kind && normalizeCatalogName(o.name) === normalizeCatalogName(value ?? ''),
            )?.id;
          const selection = current.catalog ?? {
            ...emptySelection(),
            brandId: match('brand', current.brand),
            colorIds: [match('color', current.color)].filter((id): id is string => !!id),
            compositionIds: [match('composition', current.composition)].filter((id): id is string => !!id),
            finishIds: [match('finish', current.finish)].filter((id): id is string => !!id),
          };
          return {
            ...current,
            catalog: selection,
            scope: !initial ? 'shared' : current.scope,
          };
        });
      })
      .catch((e) => {
        if (!dead) setError(e instanceof Error ? e.message : '분류를 불러오지 못했어요.');
      });
    return () => {
      dead = true;
    };
  }, [userId, initial]);
  const selection = form.catalog ?? emptySelection();
  const selectCatalog = (key: keyof CatalogSelection, ids: string[]) =>
    setForm((current) => ({
      ...current,
      catalog: {
        ...(current.catalog ?? emptySelection()),
        [key]: key === 'brandId' || key === 'subcategoryId' ? ids[0] : ids,
      },
    }));
  const catalogField = (label: string, kind: string, key: keyof CatalogSelection, multiple = false) => (
    <CatalogSelect
      key={key === 'subcategoryId' ? key + form.category : key}
      label={label}
      options={
        kind === 'subcategory'
          ? (catalogData?.subcategories ?? []).filter((s) => s.category === form.category)
          : (catalogData?.options ?? []).filter((o) => o.kind === kind)
      }
      value={
        typeof selection[key] === 'string'
          ? [selection[key] as string]
          : ((selection[key] as string[] | undefined) ?? [])
      }
      multiple={multiple}
      onChange={(ids) => selectCatalog(key, ids)}
      onQueryChange={(pending) => setPendingQueries((current) => ({ ...current, [key]: pending }))}
    />
  );

  const [preparing, setPreparing] = useState<{ assetId: string; index: number }>();
  const [backgroundTest, setBackgroundTest] = useState<{
    assetId: string;
    direction: string;
    index: number;
    targetAssetId?: string;
  }>();
  const set = <K extends keyof MaterialInput>(key: K, value: MaterialInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setSize = (key: 'widthMm' | 'heightMm' | 'depthMm', value: number) => {
    setSizeTyped(true);
    set(key, value);
  };
  const setPricing = <K extends keyof MaterialPricing>(key: K, value: MaterialPricing[K]) =>
    setForm((current) => ({
      ...current,
      pricing: { ...(current.pricing ?? defaultMaterialPricing(current.category)), [key]: value },
    }));
  const setCategory = (category: MaterialKind) =>
    setForm((current) => {
      const currentPricing = current.pricing ?? defaultMaterialPricing(current.category);
      const supported =
        category === 'tile'
          ? ['m2', 'box', 'piece'].includes(currentPricing.unit)
          : currentPricing.unit === 'piece';
      return {
        ...current,
        ...(!sizeTyped && startingSize(category, current.installation)),
        category,
        pricing:
          !supported && currentPricing.unitPrice === null
            ? { ...currentPricing, unit: defaultMaterialPricing(category).unit }
            : currentPricing,
      };
    });
  const choosePricingUnit = (unit: QuoteUnit) => {
    if (unit === pricing.unit) return;
    if (
      pricing.unitPrice !== null &&
      !window.confirm('판매 단위가 바뀌면 기존 단가를 비우고 새 단위의 가격을 입력해야 해요. 변경할까요?')
    )
      return;
    setForm((current) => ({
      ...current,
      pricing: { ...(current.pricing ?? defaultMaterialPricing(current.category)), unit, unitPrice: null },
    }));
  };
  const setView = (index: number, value: Partial<MaterialInput['views'][number]>) =>
    setForm((current) => ({
      ...current,
      views: current.views.map((view, i) => (i === index ? { ...view, ...value } : view)),
    }));

  // Textures and product photos take several images at once, picked or dropped. The limit is what a
  // material version can store (100 each).
  const uploadFiles = async (incoming: File[], target: 'texture' | 'view' | 'cover') => {
    if (!incoming.length || !writable || uploading || busy) return;
    // The 대표 이미지 is one optional picture for the lists (no direction, no anchor, no cut-out).
    const pick =
      target === 'cover'
        ? pickImageFiles(incoming, { multiple: false })
        : pickImageFiles(incoming, {
            multiple: true,
            max: target === 'texture' ? MAX_TEXTURES : MAX_PRODUCT_VIEWS,
            current: target === 'texture' ? form.textureAssetIds.length : form.views.length,
          });
    setUploadNotice(pick.notice ?? '');
    if (pick.error) {
      setError(pick.error);
      return;
    }
    setUploading(true);
    setError('');
    try {
      for (const file of pick.files) {
        const { preview } = await importImage(
          file,
          target === 'texture' ? 'texture' : 'product',
          getRepositories().assets,
        );
        setForm((current) => {
          if (target === 'cover') return { ...current, coverAssetId: preview.id };
          if (target === 'texture')
            return { ...current, textureAssetIds: [...current.textureAssetIds, preview.id] };
          // The first photo is 정면; each next one takes the first direction not used yet.
          const direction = nextProductDirection(current.views.map((view) => view.direction));
          if (!direction) return current;
          return {
            ...current,
            views: [
              ...current.views,
              {
                assetId: preview.id,
                direction,
                anchor: { x: 0.5, y: current.installation === 'wall' ? 0.5 : 0.97 },
              },
            ],
          };
        });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '이미지를 등록하지 못했어요.');
    } finally {
      setUploading(false);
    }
  };
  const upload = (event: ChangeEvent<HTMLInputElement>, target: 'texture' | 'view' | 'cover') => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    void uploadFiles(files, target);
  };
  const locked = uploading || busy || !writable;
  const textureDrop = useFileDrop({
    disabled: locked,
    onFiles: (files) => void uploadFiles(files, 'texture'),
  });
  const viewDrop = useFileDrop({ disabled: locked, onFiles: (files) => void uploadFiles(files, 'view') });

  const applyBackgroundResult = async (result: BackgroundRemovalResult) => {
    if (!writable || (form.scope === 'shared' && !isAdmin))
      throw new Error('이 자재의 편집 권한이 없어요. 편집 가능한 탭에서 다시 시도해 주세요.');
    if (
      !backgroundTest ||
      form.views[backgroundTest.index]?.assetId !== (backgroundTest.targetAssetId ?? backgroundTest.assetId)
    )
      throw new Error('선택한 제품 사진이 바뀌었어요. 결과 창을 닫고 다시 선택해 주세요.');
    const { assetId, index } = backgroundTest;
    const assets = getRepositories().assets;
    const selected = await assets.get(assetId);
    const asset = await makeAsset(result.blob, `${selected.name} · AI 배경 제거.png`, 'product', assetId);
    asset.derivation = 'ai-alpha';
    // Save new PNG bytes before changing the draft; existing assets and material versions stay intact.
    await assets.put(asset);
    setView(index, { assetId: asset.id, product3d: undefined });
  };
  // "AI로 방향 사진 만들기": each picked photo (its background taken off) goes into its direction's
  // slot, replacing the photo there; the first reference photo can become the 대표 이미지.
  const applyMadePhotos = async (photos: MadePhoto[], cover?: File) => {
    if (!writable || (form.scope === 'shared' && !isAdmin))
      throw new Error('이 자재의 편집 권한이 없어요. 편집 가능한 탭에서 다시 시도해 주세요.');
    const assets = getRepositories().assets;
    const made: { assetId: string; direction: string; anchor: Point }[] = [];
    for (const photo of photos) {
      const asset = await makeAsset(photo.blob, `AI ${photo.direction} 사진.png`, 'product');
      asset.derivation = 'ai-alpha';
      await assets.put(asset);
      made.push({ assetId: asset.id, direction: photo.direction, anchor: photo.anchor });
    }
    const coverAssetId = cover ? (await importImage(cover, 'product', assets)).preview.id : undefined;
    setForm((current) => {
      const views = [...current.views];
      for (const view of made) {
        const at = views.findIndex((other) => other.direction === view.direction);
        if (at >= 0) views[at] = view;
        else if (views.length < MAX_PRODUCT_VIEWS) views.push(view);
      }
      return { ...current, views, ...(coverAssetId ? { coverAssetId } : {}) };
    });
  };

  const currentEdit = useRef({ form, writable, isAdmin });
  currentEdit.current = { form, writable, isAdmin };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const removeView = (index: number) => {
    const current = currentEdit.current;
    if (!alive.current || !current.writable || (current.form.scope === 'shared' && !current.isAdmin))
      throw new Error('이 자재의 편집 권한이 없어요.');
    if (!current.form.views[index]) throw new Error('선택한 각도 사진을 찾을 수 없어요.');
    const next = { ...current.form, views: current.form.views.filter((_, i) => i !== index) };
    currentEdit.current = { ...current, form: next };
    setForm(next);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!writable) {
      setError('이 탭은 읽기 전용이에요. 편집권을 가진 탭에서 저장해 주세요.');
      return;
    }
    if (!isAdmin) {
      setError('공용 자재 편집에는 서버에서 확인한 관리자 권한이 필요해요.');
      return;
    }
    if (!catalogData || Object.values(pendingQueries).some(Boolean)) {
      setError('분류 목록을 불러온 뒤 검색한 항목을 선택하거나 검색어를 지워 주세요.');
      return;
    }
    if (form.category !== 'tile') {
      const names = form.views.map((view) => view.direction);
      const twice = names.find((name, index) => names.indexOf(name) !== index);
      if (twice) {
        setError(
          `‘${twice}’ 방향 사진이 둘 이상이에요. 방향마다 한 장만 저장할 수 있어요. 방향을 바꾸거나 한 장을 제외해 주세요.`,
        );
        return;
      }
      if (form.views.length > MAX_PRODUCT_VIEWS) {
        setError(`각도 사진은 최대 ${MAX_PRODUCT_VIEWS}장까지 저장할 수 있어요. 나머지는 제외해 주세요.`);
        return;
      }
    }
    const ids = [
      selection.brandId,
      ...selection.colorIds,
      ...selection.compositionIds,
      ...selection.finishIds,
    ].filter(Boolean);
    if (
      ids.some((id) => !catalogData.options.some((o) => o.id === id && o.active)) ||
      (selection.subcategoryId &&
        !catalogData.subcategories.some(
          (o) => o.id === selection.subcategoryId && o.active && o.category === form.category,
        ))
    ) {
      setError('비활성 항목을 제거하고 등록된 항목을 다시 선택해 주세요.');
      return;
    }
    if (!form.name.trim()) {
      setError('상품명을 입력해 주세요.');
      return;
    }
    if (
      ![form.widthMm, form.heightMm, form.depthMm].every(
        (value) => Number.isFinite(value) && value > 0 && value <= 50000,
      )
    ) {
      setError('가로·세로·깊이를 0보다 크고 50,000mm 이하인 값으로 입력해 주세요.');
      return;
    }
    if (form.category === 'tile' && !form.textureAssetIds.length) {
      setError('타일 한 장의 정면 텍스처를 한 장 이상 등록해 주세요.');
      return;
    }
    if (form.category !== 'tile' && !form.views.length) {
      setError('제품 이미지를 한 장 이상 등록해 주세요.');
      return;
    }
    if (
      pricing.unitPrice !== null &&
      (!Number.isInteger(pricing.unitPrice) || pricing.unitPrice < 0 || pricing.unitPrice > 100_000_000)
    ) {
      setError('기준 단가는 0원 이상 100,000,000원 이하의 정수로 입력하거나 비워 주세요.');
      return;
    }
    if (
      pricing.boxCoverageM2 !== null &&
      (!Number.isFinite(pricing.boxCoverageM2) ||
        pricing.boxCoverageM2 <= 0 ||
        pricing.boxCoverageM2 > 100_000)
    ) {
      setError('박스당 면적은 0보다 크고 100,000㎡ 이하인 값으로 입력하거나 비워 주세요.');
      return;
    }
    if (
      pricing.piecesPerBox !== null &&
      (!Number.isInteger(pricing.piecesPerBox) || pricing.piecesPerBox < 1 || pricing.piecesPerBox > 100_000)
    ) {
      setError('박스당 수량은 1개 이상 100,000개 이하의 정수로 입력하거나 비워 주세요.');
      return;
    }
    if (!supportedUnit) {
      setError(
        '이전 판매 단위를 확인해 주세요. 타일은 박스·장·㎡, 제품은 개 단위로 등록할 수 있어요. 단위를 선택한 뒤 가격을 다시 입력해 주세요.',
      );
      return;
    }
    if (
      form.category === 'tile' &&
      pricing.unit === 'box' &&
      packaging.mismatch &&
      packagingAcknowledged !== packagingSignature
    ) {
      setError('박스당 면적과 규격으로 계산한 면적이 달라요. 사용할 등록 면적을 확인해 주세요.');
      return;
    }
    setBusy(true);
    try {
      const input: MaterialInput = {
        ...form,
        pricing: { ...pricing },
        name: form.name.trim(),
        catalog: selection,
        brand: catalogData.options.find((o) => o.id === selection.brandId)?.name ?? '',
        color: selection.colorIds.map((id) => catalogData.options.find((o) => o.id === id)!.name).join(' · '),
        composition: selection.compositionIds
          .map((id) => catalogData.options.find((o) => o.id === id)!.name)
          .join(' · '),
        finish: selection.finishIds
          .map((id) => catalogData.options.find((o) => o.id === id)!.name)
          .join(' · '),
        subcategoryName: catalogData.subcategories.find((o) => o.id === selection.subcategoryId)?.name ?? '',
        code: form.code.trim(),
        // A basin's guide shape only (item 11): as kept, or as picked here; never on another kind.
        basinShape: form.category === 'basin' ? form.basinShape : undefined,
        textureAssetIds: form.category === 'tile' ? form.textureAssetIds : [],
        // The 대표 이미지 is for products; a tile shows its texture.
        coverAssetId: form.category === 'tile' ? undefined : form.coverAssetId,
        views:
          form.category === 'tile'
            ? []
            : form.views.map((view) => ({
                assetId: view.assetId,
                direction: productViewName(view.direction),
                anchor: view.anchor,
                // Read-only compatibility: an older 360° material keeps its stored reference (docs/product3d-removal.md).
                ...(view.product3d ? { product3d: view.product3d } : {}),
              })),
      };
      const repository = getRepositories().materials;
      const result = initial
        ? await repository.update(initial.materialId, input, initial.id)
        : await repository.create(input);
      // The card's list image, after the save and without holding it up.
      void ensureListImage(getRepositories(), getMaterialImageAssetId(result)).catch(() => undefined);
      onSaved(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '자재를 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const promptSource: PromptSource = {
    category: form.category,
    widthMm: form.widthMm,
    heightMm: form.heightMm,
    depthMm: form.depthMm,
    installation: form.installation,
    details: promptDetails,
  };
  const uploadInput = (target: 'texture' | 'view' | 'cover', label: string) => (
    <label className={styles.uploadButton}>
      {label}
      <input
        type="file"
        accept={IMAGE_UPLOAD_ACCEPT}
        multiple={target !== 'cover'}
        onChange={(event) => upload(event, target)}
        disabled={uploading || busy}
        aria-label={label}
      />
    </label>
  );

  return (
    <>
      <form className={styles.materialForm} onSubmit={submit}>
        <div className={styles.formHeader}>
          <div>
            <span className={styles.eyebrow}>MATERIAL LIBRARY</span>
            <h2>{initial ? '자재 수정' : '내 자재 등록'}</h2>
            <p className="muted">
              {initial
                ? `현재 v${initial.version} · 변경 내용은 새 버전으로 저장돼요. 기존 프로젝트는 그대로 유지돼요.`
                : '제품 정보와 렌더링 이미지를 준비하면 편집기에서 바로 사용할 수 있어요.'}
            </p>
          </div>
          <button type="button" className="btn" onClick={onCancel} disabled={busy || uploading}>
            닫기
          </button>
        </div>
        <fieldset disabled={busy || uploading || !writable} className={styles.fieldset}>
          <section className={styles.formSection}>
            <div className={styles.sectionHeading}>
              <span>01</span>
              <div>
                <h3>기본 정보</h3>
                <p>상품의 이름과 실제 규격을 기록해요.</p>
              </div>
            </div>
            <div className={styles.fields}>
              <label className="field">
                상품명 *
                <input
                  className="input"
                  placeholder="예: 라이트 샌드 포세린 600"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(event) => set('name', event.target.value)}
                />
              </label>
              <label className="field">
                카테고리
                <select
                  aria-label="카테고리"
                  className="input"
                  value={form.category}
                  onChange={(event) => {
                    setCategory(event.target.value as MaterialKind);
                    selectCatalog('subcategoryId', []);
                    setPendingQueries((q) => ({ ...q, subcategoryId: false }));
                  }}
                >
                  {/* The kinds in use; a saved kind no longer offered (hidden, 문·창·샤워 커튼) stays for that material. */}
                  {pickableKinds(kinds, initial?.category).map(({ code, name }) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {catalogField('하위 카테고리', 'subcategory', 'subcategoryId')}
              {catalogField('브랜드', 'brand', 'brandId')}
              <label className="field">
                모델명 · 상품 코드
                <input
                  className="input"
                  placeholder="상품 코드"
                  maxLength={100}
                  value={form.code}
                  onChange={(event) => set('code', event.target.value)}
                />
              </label>
              {catalogField('색상', 'color', 'colorIds', true)}
              {catalogField('재질', 'composition', 'compositionIds', true)}
              {catalogField('마감', 'finish', 'finishIds', true)}
            </div>
            {initial && !initial.catalog && [initial.brand, initial.color, initial.finish].some(Boolean) && (
              <p className="muted">
                이전 기록: {[initial.brand, initial.color, initial.finish].filter(Boolean).join(' / ')}.
                일치하는 등록 항목만 연결했어요. 저장 전에 선택 항목을 확인해 주세요.
              </p>
            )}
            <p className="muted">새 자재는 공개 라이브러리에 등록돼요. 기존 자재의 공개 범위는 유지돼요.</p>
            <div className={styles.dimensions}>
              <label className="field">
                가로 (mm)
                <input
                  className="input"
                  type="number"
                  min=".1"
                  max="50000"
                  step=".1"
                  required
                  value={form.widthMm}
                  onChange={(event) => setSize('widthMm', Number(event.target.value))}
                />
              </label>
              <label className="field">
                {form.category === 'tile' ? '세로' : '높이'} (mm)
                <input
                  className="input"
                  type="number"
                  min=".1"
                  max="50000"
                  step=".1"
                  required
                  value={form.heightMm}
                  onChange={(event) => setSize('heightMm', Number(event.target.value))}
                />
              </label>
              <label className="field">
                {form.category === 'tile' ? '두께' : '깊이'} (mm)
                <input
                  className="input"
                  type="number"
                  min=".1"
                  max="50000"
                  step=".1"
                  required
                  value={form.depthMm}
                  onChange={(event) => setSize('depthMm', Number(event.target.value))}
                />
              </label>
            </div>
            <label className="field">
              설명
              <textarea
                className="input"
                rows={3}
                placeholder="제품 특징이나 시공 시 참고할 내용을 적어 주세요."
                maxLength={2000}
                value={form.description}
                onChange={(event) => set('description', event.target.value)}
              />
            </label>
          </section>

          <section className={styles.formSection}>
            <div className={styles.sectionHeading}>
              <span>02</span>
              <div>
                <h3>{form.category === 'tile' ? '타일 텍스처 준비' : '제품 이미지'}</h3>
                <p>
                  {form.category === 'tile'
                    ? '타일 한 장의 정면 사진을 등록하세요. 여러 장이 찍혔다면 사각형으로 한 장만 선택하고, 기울어진 사진은 네 점으로 보정할 수 있어요.'
                    : '목록에는 대표 이미지가 있으면 그것을, 없으면 정면 사진을, 정면이 없으면 첫 사진을 보여줘요. 배경은 AI 배경 제거로 지울 수 있어요.'}
                </p>
              </div>
            </div>
            {form.category === 'tile' ? (
              <>
                <div className={styles.fields}>
                  <label className="field">
                    사용 면
                    <select
                      aria-label="사용 면"
                      className="input"
                      value={form.usage}
                      onChange={(event) => set('usage', event.target.value as MaterialInput['usage'])}
                    >
                      <option value="both">벽·바닥 공용</option>
                      <option value="wall">벽용</option>
                      <option value="floor">바닥용</option>
                    </select>
                  </label>
                  <label className="field">
                    기본 시공 패턴
                    <select
                      aria-label="기본 시공 패턴"
                      className="input"
                      value={form.defaultPattern}
                      onChange={(event) =>
                        set('defaultPattern', event.target.value as MaterialInput['defaultPattern'])
                      }
                    >
                      <option value="grid">기본 격자</option>
                      <option value="brick">1/2 엇갈림</option>
                    </select>
                  </label>
                  <label className="field">
                    기본 줄눈 폭 (mm)
                    <input
                      className="input"
                      type="number"
                      min="0"
                      max="30"
                      step=".5"
                      value={form.defaultGroutWidth}
                      onChange={(event) => set('defaultGroutWidth', Number(event.target.value))}
                    />
                  </label>
                  <label className="field">
                    기본 줄눈 색상
                    <div className={styles.colorField}>
                      <input
                        type="color"
                        value={form.defaultGroutColor}
                        onChange={(event) => set('defaultGroutColor', event.target.value)}
                        aria-label="기본 줄눈 색상"
                      />
                      <span>{form.defaultGroutColor}</span>
                    </div>
                  </label>
                </div>
                <div
                  className={`${styles.toolbar}${textureDrop.dragging ? ' file-drop-active' : ''}`}
                  data-drop-label="여기에 놓으면 여러 장을 한꺼번에 올려요"
                  data-testid="texture-drop"
                  {...textureDrop.dropProps}
                >
                  {uploadInput('texture', '+ 타일 텍스처 올리기')}
                  <span className="muted">
                    무늬가 다른 여러 장을 등록하면 반복할 때 섞어서 사용해요. 여러 장을 한꺼번에 선택하거나 이
                    줄에 끌어 놓을 수 있어요(최대 {MAX_TEXTURES}장).
                  </span>
                </div>
                <div className={styles.textureGrid} {...textureDrop.dropProps}>
                  {form.textureAssetIds.map((id, index) => (
                    <div key={`${id}-${index}`} className={styles.textureCard}>
                      <AssetImage assetId={id} alt={`타일 텍스처 ${index + 1}`} />
                      <div className={styles.textureBody}>
                        <strong>텍스처 {index + 1}</strong>
                        <span className="muted">
                          {form.widthMm} × {form.heightMm} mm
                        </span>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setPreparing({ assetId: id, index })}
                        >
                          한 장 선택·정면 보정
                        </button>
                        <div className={styles.toolbar}>
                          <button
                            type="button"
                            className={styles.textButton}
                            onClick={() =>
                              set(
                                'textureAssetIds',
                                form.textureAssetIds.filter((_, i) => i !== index),
                              )
                            }
                          >
                            제외
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {!form.textureAssetIds.length && (
                  <div className={styles.emptyAsset}>
                    아직 타일 텍스처가 없어요.
                    <br />
                    <span>타일 무늬가 잘 보이는 사진을 올려 주세요.</span>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className={styles.fields}>
                  <label className="field">
                    설치 방식
                    <select
                      aria-label="설치 방식"
                      className="input"
                      value={form.installation}
                      onChange={(event) =>
                        set('installation', event.target.value as MaterialInput['installation'])
                      }
                    >
                      <option value="floor">바닥형</option>
                      <option value="wall">벽걸이형</option>
                      <option value="embedded">매립형</option>
                    </select>
                  </label>
                  <div className={styles.note}>
                    2D 이미지 배치 · 이미지 평면 회전을 지원해요.
                    <br />
                    방향별 사진을 등록하면 공간에서 방향에 맞는 사진을 골라 써요.
                  </div>
                </div>
                <DirectionPhotoGenerator
                  key={form.category}
                  category={kindBehavior(form.category)}
                  widthMm={form.widthMm}
                  heightMm={form.heightMm}
                  depthMm={form.depthMm}
                  installation={form.installation}
                  userId={userId}
                  disabled={locked || (form.scope === 'shared' && !isAdmin)}
                  hasCover={!!form.coverAssetId}
                  basinShape={form.basinShape}
                  onBasinShapeChange={(shape) => set('basinShape', shape)}
                  onApply={applyMadePhotos}
                />
                <DirectionPhotoPrompts source={promptSource} onDetailsChange={setPromptDetails} />
                <div
                  className={`${styles.toolbar}${viewDrop.dragging ? ' file-drop-active' : ''}`}
                  data-drop-label="여기에 놓으면 여러 장을 한꺼번에 올려요"
                  data-testid="view-drop"
                  {...viewDrop.dropProps}
                >
                  {uploadInput('view', '+ 제품 이미지 올리기')}
                  <span className="muted">
                    정면·왼쪽·오른쪽·뒤, 제품이 바라보는 방향마다 한 장씩 등록해요. 여러 장을 한꺼번에
                    선택하거나 이 줄에 끌어 놓을 수 있어요(최대 {MAX_PRODUCT_VIEWS}장).
                  </span>
                </div>
                <ul className={styles.note} data-testid="view-guide">
                  <li>
                    정면 사진 1장이면 시작할 수 있어요. 옆(왼쪽·오른쪽)·뒤 사진을 더 올리면 옆·뒤 화면이
                    자연스러워져요.
                  </li>
                  <li>
                    사진을 올리지 않은 방향에서는 다른 방향 사진이 대신 보여요. 모양이 달라 보이거나 어색할 수
                    있어요.
                  </li>
                  <li>
                    위·아래에서 찍은 사진은 방 화면에 쓰이지 않아요. 눈높이에서 약 10° 위에서 찍은 사진을 올려
                    주세요. 위에서 찍은 사진은 대표 이미지로 쓰세요.
                  </li>
                </ul>
                {retiredCount > 0 && (
                  <p role="status" className={styles.note} data-testid="retired-views-notice">
                    이 자재에는 위·아래에서 찍은 사진 {retiredCount}장이 있었어요. 방 화면에 쓰이지 않아서
                    목록에서 뺐고, 저장하면 새 버전에서는 사라져요. 이전 프로젝트는 이전 버전 그대로 보여요.
                  </p>
                )}
                <div className={styles.viewGrid} {...viewDrop.dropProps}>
                  {form.views.map((view, index) => (
                    <div key={`${view.assetId}-${index}`} className={styles.viewCard}>
                      <AnchorPicker
                        assetId={view.assetId}
                        anchor={view.anchor}
                        onChange={(anchor) => setView(index, { anchor })}
                        front={checksFrontSymmetry(view.direction)}
                      />
                      <AngleNameSelect
                        label={`촬영 방향 ${index + 1}`}
                        value={view.direction}
                        onChange={(direction) => setView(index, { direction, directionWas: undefined })}
                        disabled={busy || uploading}
                        taken={form.views.filter((_, i) => i !== index).map((other) => other.direction)}
                        unreadName={view.directionWas}
                      />
                      {isProductDirection(view.direction) && (
                        <DirectionPromptCopy source={promptSource} direction={view.direction} />
                      )}
                      <p className={styles.note}>
                        사진에서 {form.installation === 'wall' ? '벽 부착점' : '바닥 접점'}을 눌러 + 기준점을
                        맞추세요.
                      </p>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || uploading || !!backgroundTest}
                        aria-label={`${view.direction} 사진 AI 배경 제거 테스트`}
                        onClick={() =>
                          setBackgroundTest({ assetId: view.assetId, direction: view.direction, index })
                        }
                      >
                        AI 배경 제거 테스트
                      </button>
                      <div className={styles.toolbar}>
                        <button
                          type="button"
                          className={styles.textButton}
                          onClick={() => {
                            if (
                              window.confirm(
                                `‘${view.direction || '이 각도'}’ 사진을 삭제할까요? 다른 각도는 유지돼요.`,
                              )
                            )
                              removeView(index);
                          }}
                        >
                          제외
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className={`${styles.toolbar}`} data-testid="cover-row">
                  {uploadInput(
                    'cover',
                    form.coverAssetId ? '대표 이미지 바꾸기' : '+ 대표 이미지 올리기(선택)',
                  )}
                  <span className="muted">
                    자재 목록·카탈로그에 보이는 그림이에요. 방 화면에는 쓰이지 않아요. 올리지 않으면 정면
                    사진이 보여요. 배경을 지우지 않은 연출 사진도 괜찮아요(JPG·PNG·WebP, 25MB 이하, 한 장).
                  </span>
                </div>
                {form.coverAssetId && (
                  <div className={styles.viewGrid}>
                    <div className={styles.viewCard} data-testid="cover-card">
                      <AssetImage
                        assetId={form.coverAssetId}
                        alt="대표 이미지"
                        className={styles.coverImage}
                      />
                      <div className={styles.toolbar}>
                        <button
                          type="button"
                          className={styles.textButton}
                          disabled={busy || uploading}
                          onClick={() => set('coverAssetId', undefined)}
                        >
                          대표 이미지 지우기
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {!form.views.length && (
                  <div className={styles.emptyAsset}>
                    아직 배치용 제품 이미지가 없어요.
                    <br />
                    <span>제품 사진을 올린 뒤 AI 배경 제거 테스트로 배경을 지울 수 있어요.</span>
                  </div>
                )}
              </>
            )}
          </section>
          <section className={styles.formSection}>
            <div className={styles.sectionHeading}>
              <span>03</span>
              <div>
                <h3>단가와 포장 정보</h3>
                <p>
                  시안에 자재를 적용할 때 가져오는 기준값이에요. 시안의 사용 내역에서 따로 수정할 수 있어요.
                </p>
              </div>
            </div>
            <div className={styles.fields}>
              <label className="field">
                판매 단위
                <select
                  className="input"
                  aria-label="판매 단위"
                  value={pricing.unit}
                  onChange={(event) => choosePricingUnit(event.target.value as QuoteUnit)}
                >
                  {!supportedUnit && (
                    <option value={pricing.unit}>
                      {QUOTE_UNIT_LABELS[pricing.unit]} · 이전 단위 확인 필요
                    </option>
                  )}
                  {(form.category === 'tile' ? (['box', 'piece', 'm2'] as const) : (['piece'] as const)).map(
                    (unit) => (
                      <option key={unit} value={unit}>
                        {unit === 'piece'
                          ? form.category === 'tile'
                            ? '장'
                            : '개'
                          : QUOTE_UNIT_LABELS[unit]}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="field">
                기준 단가 (원 /{' '}
                {pricing.unit === 'piece' && form.category === 'tile'
                  ? '장'
                  : QUOTE_UNIT_LABELS[pricing.unit]}
                )
                <input
                  className="input"
                  aria-label="기준 단가"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="100000000"
                  step="1"
                  placeholder="미등록"
                  value={pricing.unitPrice ?? ''}
                  onChange={(event) =>
                    setPricing('unitPrice', event.target.value === '' ? null : Number(event.target.value))
                  }
                />
              </label>
              {pricing.unit === 'box' && form.category === 'tile' && (
                <>
                  <label className="field">
                    박스당 면적 (㎡)
                    <input
                      className="input"
                      type="number"
                      inputMode="decimal"
                      min="0.000001"
                      max="100000"
                      step="any"
                      placeholder="예: 1.44"
                      value={pricing.boxCoverageM2 ?? ''}
                      onChange={(event) =>
                        setPricing(
                          'boxCoverageM2',
                          event.target.value === '' ? null : Number(event.target.value),
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    박스당 수량 (장)
                    <input
                      className="input"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="100000"
                      step="1"
                      placeholder="예: 4"
                      value={pricing.piecesPerBox ?? ''}
                      onChange={(event) =>
                        setPricing(
                          'piecesPerBox',
                          event.target.value === '' ? null : Number(event.target.value),
                        )
                      }
                    />
                  </label>
                </>
              )}
            </div>
            {!supportedUnit && (
              <p role="alert" className={styles.error}>
                이전 자재의 판매 단위예요. 단위를 확인하고 해당 단가를 다시 입력해 주세요. 기존 가격을 자동
                환산하지 않아요.
              </p>
            )}
            <p className={styles.pricingNote}>
              단가를 비우면 미입력으로 표시하고, 0원을 입력하면 0원으로 계산해요.
              {pricing.unit === 'box' && form.category === 'tile' && (
                <>
                  <br />
                  박스당 면적이 비어 있으면 타일 규격과 박스당 수량으로 계산해요.
                </>
              )}
            </p>
            {pricing.unit === 'box' &&
              form.category === 'tile' &&
              packaging.calculatedCoverageM2 !== null && (
                <p className={styles.pricingNote}>
                  규격 × 박스당 수량:{' '}
                  {packaging.calculatedCoverageM2.toLocaleString('ko-KR', { maximumFractionDigits: 6 })}㎡
                </p>
              )}
            {pricing.unit === 'box' && form.category === 'tile' && packaging.mismatch && (
              <div className={styles.note}>
                <p>
                  등록한 박스 면적 {pricing.boxCoverageM2}㎡와 규격으로 계산한{' '}
                  {packaging.calculatedCoverageM2}㎡가 달라요.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={packagingAcknowledged === packagingSignature}
                    onChange={(event) =>
                      setPackagingAcknowledged(event.target.checked ? packagingSignature : '')
                    }
                  />{' '}
                  등록한 박스당 면적을 기준으로 사용할 것을 확인했어요.
                </label>
              </div>
            )}
          </section>
        </fieldset>
        {uploading && (
          <p role="status" className={styles.note}>
            이미지를 검사하고 원본과 편집용 이미지를 저장하고 있어요…
          </p>
        )}
        {!uploading && uploadNotice && (
          <p role="status" className={styles.note}>
            {uploadNotice}
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <footer className={styles.formFooter}>
          <span className="muted">
            {initial
              ? '새 버전은 이후에 적용하는 자재부터 사용돼요.'
              : form.scope === 'shared'
                ? '등록한 자재는 로그인 사용자에게 공개돼요.'
                : '등록한 자재는 내 자재 목록에 저장돼요.'}
          </span>
          <div className={styles.toolbar}>
            <button type="button" className="btn" disabled={busy || uploading} onClick={onCancel}>
              취소
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || uploading || !writable || (form.scope === 'shared' && !isAdmin)}
            >
              {busy ? '저장 중…' : initial ? '새 버전 저장' : '자재 등록'}
            </button>
          </div>
        </footer>
      </form>
      {backgroundTest && (
        <BackgroundRemovalTest
          {...backgroundTest}
          onApply={applyBackgroundResult}
          canApply={writable && (form.scope !== 'shared' || isAdmin)}
          onClose={() => setBackgroundTest(undefined)}
        />
      )}
      {preparing && (
        <ImagePreparer
          {...preparing}
          widthMm={form.widthMm}
          heightMm={form.heightMm}
          onSaved={(id) => {
            set(
              'textureAssetIds',
              form.textureAssetIds.map((value, index) => (index === preparing.index ? id : value)),
            );
            setPreparing(undefined);
          }}
          onCancel={() => setPreparing(undefined)}
        />
      )}
    </>
  );
}
