'use client';
import { getPlacementViewIndex, getPreferredProductViewIndex } from '@/lib/material-images';
import { readProductDirection, viewDirection } from '@/lib/product-direction';
import { findFreeSlot, fixtureSlotBox, slotObstacles, type FreeSlot } from '@/lib/room-slot';
import { freeWallSlot } from '@/lib/room-wall-contact';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ruler,
  Layers,
  Undo2,
  Redo2,
  Sparkles,
  Download,
  Save,
  Plus,
  Search,
  HelpCircle,
  X,
  Columns2,
  Check,
  ExternalLink,
  MoreHorizontal,
} from 'lucide-react';
import { useRepositories, type EditorRepositories } from '@/components/repository-context';
import {
  EditingCapabilitiesProvider,
  LoginRequiredIcon,
  type GuestEditorContext,
} from './editing-capabilities';
export type { GuestEditorContext } from './editing-capabilities';
import {
  cloudRecovery,
  inspectRecovery,
  projectContentKey,
  recoveryKey,
  registerStorageTransitionGuard,
  registerAccountChangeCheckpoint,
  type ProjectRecovery,
  type RecoveryScope,
} from '@/lib/storage/recovery';
import { createSaveScheduler } from '@/lib/storage/save-scheduler';
import MaterialUsagePanel, { flushMaterialUsageInputs } from '@/components/materials/material-usage-panel';
import { useEditor } from '@/lib/editor-store';
import {
  getActiveDesign,
  getActiveScene,
  createProjectFromLegacyFrame,
  duplicateProjectDocument,
  MAX_DESIGNS,
  MAX_COMPARISON_DESIGNS,
} from '@/lib/designs';
import { useDesignThumbnail } from '@/components/designs/use-design-preview';
import { ModelLoadingProgress, useModelLoadingProgress } from '@/components/model-loading-progress';
import { ProgressMeter } from '@/components/progress-meter';
import { usePhotoEffectsPreference } from '@/components/photo-effects-preference';
import { DEEPLAB_LOAD } from '@/lib/ai-progress';
import DesignManager from '@/components/designs/design-manager';
import DesignComparison from '@/components/designs/design-comparison';
import { getEditingScene, projectScenes } from '@/lib/comparison';
import ReconstructionReviewPanel from '@/components/reconstruction/reconstruction-review';
import reconstructionStyles from '@/components/reconstruction/reconstruction.module.css';
import { type MaterialKind, type MaterialVersion, type Scene, type ProjectDocument } from '@/lib/types';
import { AssetImage } from '@/components/materials/asset-image';
import { useSharedCatalogAdmin } from '@/components/materials/shared-access';
import { fixturesOpenForTests } from '@/lib/fixture-access';
import { MaterialForm } from '@/components/materials/material-form';
import { MaterialFacets } from '@/components/materials/material-facets';
import { SortSelect } from '@/components/materials/sort-select';
import { useAccess } from '../app-provider';
import CanvasWorkspace from './canvas-workspace';
import Inspector from './inspector';
import AiExport from './ai-export';
import type { AiPreview } from './ai-view-picker';
import { prepareReferenceImage } from '@/lib/ai-export/client';
import { REFINE_CROP_EDGE, REFINE_MARGIN, REFINE_MAX_PRODUCTS } from '@/lib/ai-export/refine';
import {
  photoProductCount,
  refineTargets,
  visibleCeiling,
  type FluxCaptureSource,
} from '@/lib/ai-export/scene';
import { FLUX_BACKDROP, fluxRoom } from '@/lib/ai-export/view';
import { GLARE_SOFT_ROUGHNESS, inputPxPerMm, widenedJointMm, widenJoints } from '@/lib/ai-export/joints';
import { fluxInputLayout } from '@/lib/ai-export/contract';
import type { RoomViewState } from '@/lib/room-viewer/view-state';
import type { PhotoCompositor } from '@/lib/render/compositor';
import { accountLabel } from '@/lib/auth/credential-account';
import { effectiveFacets, emptyFacets, hasFacets } from '@/lib/catalog/facets';
import {
  DEFAULT_SORT,
  editorTabQuery,
  type MaterialPageQuery,
  type MaterialSort,
} from '@/lib/catalog/paging';
import type { MaterialCard } from '@/lib/catalog/cards';
import type { MaterialEntry, VersionBatch } from '@/lib/repositories/contracts';
import { LoadMore } from '@/components/materials/load-more';
import { useMaterialPages, useSettled } from '@/components/materials/use-material-pages';
import { withSceneVersions } from './scene-versions';
import { FixtureKindChips } from './fixture-kind-chips';
import { importImage } from '@/lib/images';
import RoomDialog from '@/components/rooms/room-dialog';
import RoomViewer from '@/components/rooms/room-viewer';
import { removeWallFeature } from '@/lib/wall-feature-editing';
import RoomCanvasWorkspace from '@/components/rooms/room-canvas-workspace';
import { projectDesignPreviewRoomContext } from '@/lib/render/design-preview-context';
import { projectPhotoLight } from '@/lib/reconstruction/photo-lighting';
import type { RoomDefinition, RoomFace } from '@/lib/room-types';
import { renderRoomBackground } from '@/lib/room-background';
import { projectWallFeatureResizeError, roomResetWarnings } from '@/lib/room-editing';
import { createPlacedFixture, createRoomPlacement, projectRoomFixture } from '@/lib/room-fixtures';
import { keptByLayout, layoutBlockedReason, layoutNotes, placeLayout } from '@/lib/fixture-layouts';
import { prepareLayoutItems } from '@/lib/fixture-layouts-client';
import type { PublicLayout } from '@/lib/fixture-layout-contract';
import type { PublicPlacement } from '@/lib/catalog/placement-contract';
import { FixtureLayoutsPanel, useFixtureLayouts } from './fixture-layouts-panel';
import { homography, transformPoint } from '@/lib/render/math';
import { detectSurfaces } from '@/lib/render/auto-surfaces';
import type { RoomSegmentation } from '@/lib/segmentation';
import { analyzeWallGeometry, applyWallGeometry } from '@/lib/render/wall-geometry';
import './editor-studio.css';
import { nextExportProgress, type ExportProgress } from '@/lib/room-viewer/export-progress';
const pendingProjectSaves = new Map<string, Promise<boolean>>();
const drawerCardId = (card: MaterialCard) => card.materialId;
export type AdminEditorContext = { actorUserId: string; owner: { id: string; name: string; email: string } };
/** The 기본 배치 editor (src/components/admin/layout-studio.tsx): its own bar and way back. */
export type LayoutStudioContext = { bar: ReactNode; onBack: () => void };
type EditorProps = {
  id: string;
  adminContext?: AdminEditorContext;
  guestContext?: GuestEditorContext;
  layoutStudio?: LayoutStudioContext;
};
export default function Editor(props: EditorProps) {
  const repositories = useRepositories();
  const access = useAccess();
  const guest = !!props.guestContext && repositories.mode === 'guest' && !props.adminContext;
  const requestLogin = props.guestContext?.requestLogin;
  const capabilities = useMemo(
    () => ({
      writable: guest || access.writable,
      guest,
      layoutStudio: !!props.layoutStudio,
      requestLogin: (feature: string) => requestLogin?.(feature),
    }),
    [guest, access.writable, requestLogin, props.layoutStudio],
  );
  return (
    <EditingCapabilitiesProvider value={capabilities}>
      <EditorWorkspace {...props} />
    </EditingCapabilitiesProvider>
  );
}
function EditorWorkspace({ id, adminContext, guestContext, layoutStudio }: EditorProps) {
  const studio = !!layoutStudio;
  const repositories = useRepositories();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreId = useId();
  useEffect(() => {
    if (!moreOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !moreRef.current?.contains(event.target)) setMoreOpen(false);
    };
    const wideScreen = window.matchMedia('(min-width: 1281px)');
    const onWideScreen = () => {
      if (wideScreen.matches) setMoreOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    wideScreen.addEventListener('change', onWideScreen);
    return () => {
      document.removeEventListener('pointerdown', outside);
      wideScreen.removeEventListener('change', onWideScreen);
    };
  }, [moreOpen]);
  const [adminConflict, setAdminConflict] = useState(false);
  const [adminServer, setAdminServer] = useState<ProjectDocument | null>(null);
  const [adminReloadBusy, setAdminReloadBusy] = useState(false);
  const st = useEditor(),
    router = useRouter(),
    access = useAccess();
  const isGuest = !!guestContext && repositories.mode === 'guest' && !adminContext;
  const writable = isGuest || access.writable;
  const ready = isGuest || access.ready;
  const { mode: storageMode, userId } = access;
  const requestLogin = guestContext?.requestLogin;
  const requireLogin = useCallback(
    (feature: string) => {
      if (!isGuest || studio) return false;
      requestLogin?.(feature);
      return true;
    },
    [isGuest, studio, requestLogin],
  );
  const catalogAdmin = useSharedCatalogAdmin();
  const canManageCatalog = catalogAdmin && !adminContext && !isGuest;
  // For now only administrators get the 위생도기 tab (src/lib/fixture-access.ts says how to open it).
  // The 기본 배치 editor is behind AdminGuard; its working room has no account to ask about.
  const canPlaceFixtures = catalogAdmin || studio || fixturesOpenForTests();
  // Each used material's current version (the usage panel's latest prices); the drawer pages its own list.
  const [latest, setLatest] = useState<MaterialEntry[]>([]),
    [materials, setMaterials] = useState<Record<string, MaterialVersion>>({}),
    [error, setError] = useState(''),
    [tab, setTab] = useState<'wall' | 'floor' | 'fixtures'>(studio ? 'fixtures' : 'floor'),
    // The 기본 배치 tab shows in place of the drawer, whose tab and list stay as they were (no request).
    [layoutsOpen, setLayoutsOpen] = useState(false),
    [placingLayout, setPlacingLayout] = useState(''),
    // The 위생도기 tab's kind chip; kept while the editor is open.
    [fixtureKind, setFixtureKind] = useState<'all' | MaterialKind>('all'),
    [search, setSearch] = useState(''),
    [facets, setFacets] = useState(emptyFacets),
    // The drawer's order; kept across tabs while the editor is open.
    [sort, setSort] = useState<MaterialSort>(DEFAULT_SORT),
    [form, setForm] = useState(false),
    [help, setHelp] = useState(false),
    [ai, setAi] = useState(false),
    [exporting, setExporting] = useState(false),
    [aiExporting, setAiExporting] = useState(false),
    [exportModal, setExportModal] = useState(false),
    [roomOpen, setRoomOpen] = useState(false),
    [roomViewerOpen, setRoomViewerOpen] = useState(false),
    [referenceOpen, setReferenceOpen] = useState(false),
    [reviewOpen, setReviewOpen] = useState(true),
    [beforeCatalog, setBeforeCatalog] = useState(false),
    [format, setFormat] = useState<'image/png' | 'image/jpeg'>('image/png'),
    [compare, setCompare] = useState(false),
    [designsOpen, setDesignsOpen] = useState(false),
    [comparisonOpen, setComparisonOpen] = useState(false),
    [hasCompared, setHasCompared] = useState(false),
    [legacyOpen, setLegacyOpen] = useState(false),
    [catalogOpen, setCatalogOpen] = useState(false),
    [inspectorOpen, setInspectorOpen] = useState(false),
    [loaded, setLoaded] = useState(false),
    [savingPreview, setSavingPreview] = useState(false),
    [detectionStatus, setDetectionStatus] = useState(''),
    detectionModel = useModelLoadingProgress(DEEPLAB_LOAD),
    [detectionNotice, setDetectionNotice] = useState(''),
    [drawerReload, setDrawerReload] = useState(0),
    [picking, setPicking] = useState('');
  /** Samples averaged so far while a 3D download is made in high quality. */
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const exportAbort = useRef<AbortController | null>(null);
  const [photoEffects, setPhotoEffects] = usePhotoEffectsPreference();
  const [recoveryStatus, setRecoveryStatus] = useState('');
  const [recoveryPrompt, setRecoveryPrompt] = useState<{
    record: ProjectRecovery;
    kind: 'recoverable' | 'conflict' | 'unavailable';
  } | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryArchives, setRecoveryArchives] = useState<ProjectRecovery[]>([]);
  const scope = useMemo<RecoveryScope | null>(
    () =>
      !isGuest && !adminContext && userId && typeof window !== 'undefined'
        ? { origin: window.location.origin, backend: storageMode, userId, projectId: id }
        : null,
    [id, storageMode, userId, adminContext, isGuest],
  );
  const scopeKey = isGuest
    ? JSON.stringify(['guest', id])
    : adminContext
      ? JSON.stringify(['admin', adminContext.actorUserId, adminContext.owner.id, id])
      : scope
        ? recoveryKey(scope)
        : JSON.stringify(['pending-account', id]);
  const currentScopeKey = useRef(scopeKey);
  currentScopeKey.current = scopeKey;
  const session = useRef<{ key: string; repo: EditorRepositories; dead: boolean } | null>(null);
  const materialsRef = useRef(materials);
  materialsRef.current = materials;
  const recoveryPromptRef = useRef(recoveryPrompt);
  recoveryPromptRef.current = recoveryPrompt;
  const lastRecoveryContent = useRef('');
  const cloudCommittedContent = useRef('');
  const recoveryCopy = useRef<ProjectDocument | null>(null);
  const activeDesign = st.project ? getActiveDesign(st.project) : undefined;
  const roomContext = st.project ? projectDesignPreviewRoomContext(st.project) : undefined;
  const photoLight = st.project ? projectPhotoLight(st.project) : undefined;
  const assetReader = useCallback((assetId: string) => repositories.assets.get(assetId), [repositories]);
  useDesignThumbnail({
    projectId: id,
    sharedRevision: st.project?.shared.revision ?? 0,
    design: loaded ? (activeDesign ?? null) : null,
    materials,
    assetReader,
    roomContext,
    lighting: photoLight,
    transient: isGuest,
    enabled:
      !isGuest &&
      loaded &&
      !roomViewerOpen &&
      !comparisonOpen &&
      !designsOpen &&
      !st.draft &&
      !detectionStatus,
    delayMs: 500,
  });
  useEffect(() => {
    if (!adminContext && !isGuest) return;
    return () => {
      if (useEditor.getState().project?.id === id)
        useEditor.setState({ project: null, draft: null, selection: null, saveStatus: 'saved', error: '' });
    };
  }, [id, adminContext, isGuest]);
  const renderer = useRef<PhotoCompositor | null>(null);
  const applyRequest = useRef(0);
  const roomRequest = useRef(0);
  const detectedPhotos = useRef(new Map<string, Promise<RoomSegmentation>>());
  const lastSaveError = useRef('');
  useEffect(() => {
    setRoomOpen(false);
    setRoomViewerOpen(false);
    const requests = roomRequest;
    return () => {
      requests.current++;
    };
  }, [id, writable]);
  useEffect(() => {
    setExportModal(false);
    setAiExporting(false);
    setCatalogOpen(false);
    setInspectorOpen(false);
    setDetectionStatus('');
    setDetectionNotice('');
    applyRequest.current++;
  }, [id, scopeKey, st.project?.activeDesignId]);
  useEffect(() => {
    if (loaded && Object.keys(materials).length) useEditor.getState().initializeUsage(materials);
  }, [loaded, materials]);
  const onRenderer = useCallback((r: PhotoCompositor | null) => {
    renderer.current = r;
  }, []);
  const onError = useCallback((message: string) => setError(message), []);
  /** A new material in the drawer: its first page again (the scene keeps the versions it uses). */
  const refresh = useCallback(() => setDrawerReload((value) => value + 1), []);
  /** Versions a reconstruction change just made, read before the scene refers to them. */
  const readVersions = useCallback(
    async (versionIds: string[]) => {
      const missing = [...new Set(versionIds)].filter((versionId) => !materialsRef.current[versionId]);
      if (!missing.length) return;
      const { versions } = await repositories.materials.getVersions(missing);
      const read = Object.fromEntries(versions.map((version) => [version.id, version]));
      materialsRef.current = { ...materialsRef.current, ...read };
      setMaterials((previous) => ({ ...previous, ...read }));
    },
    [repositories],
  );
  const settledSearch = useSettled(search);
  const drawerQuery: MaterialPageQuery = {
    ...editorTabQuery(tab, fixtureKind === 'all' ? undefined : fixtureKind),
    ...(settledSearch ? { q: settledSearch } : {}),
    ...(hasFacets(facets) ? { facets } : {}),
    ...(sort === DEFAULT_SORT ? {} : { sort }),
    options: true,
  };
  const fetchDrawerPage = useCallback(
    (query: MaterialPageQuery) => repositories.materials.page(query),
    [repositories],
  );
  const drawer = useMaterialPages(
    fetchDrawerPage,
    drawerQuery,
    JSON.stringify([drawerQuery, scopeKey, drawerReload]),
    loaded,
    drawerCardId,
  );
  const drawerGrid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const requests = applyRequest;
    setDetectionStatus('');
    setDetectionNotice('');
    return () => {
      requests.current++;
    };
  }, [id]);
  useEffect(() => {
    const current = useEditor.getState();
    const selected =
      current.project &&
      getEditingScene(current.project, current.editing).surfaces.find((s) => s.id === st.selection);
    if (selected && !studio) {
      setTab(selected.kind);
      setLayoutsOpen(false);
    }
  }, [st.selection, id, st.editing, studio]);
  const pendingKind = st.pendingRegion?.kind;
  useEffect(() => {
    if (pendingKind) {
      setTab(pendingKind);
      setLayoutsOpen(false);
    }
  }, [pendingKind]);
  useEffect(() => {
    if (!canPlaceFixtures && tab === 'fixtures') setTab('floor');
  }, [canPlaceFixtures, tab]);
  useEffect(() => {
    if (!ready || (!scope && !adminContext && !isGuest)) return;
    const operation = { key: scopeKey, repo: repositories, dead: false };
    session.current = operation;
    setLoaded(false);
    setRecoveryPrompt(null);
    setRecoveryArchives([]);
    setRecoveryStatus('');
    lastRecoveryContent.current = '';
    lastSaveError.current = '';
    cloudCommittedContent.current = '';
    recoveryCopy.current = null;
    void (async () => {
      try {
        const repo = operation.repo;
        await pendingProjectSaves.get(scopeKey);
        let recovery: ProjectRecovery | undefined;
        if (scope) {
          try {
            recovery = await cloudRecovery.read(scope);
            const archives = await cloudRecovery.archives(scope);
            if (!operation.dead) setRecoveryArchives(archives);
          } catch (e) {
            if (!operation.dead) setRecoveryStatus(e instanceof Error ? e.message : String(e));
          }
        }
        let project: ProjectDocument;
        let unavailable = false;
        try {
          project = await repo.projects.load(id);
        } catch (e) {
          // Cached drafts may be opened only for this already authenticated account.
          if (!recovery) throw e;
          project = recovery.document;
          unavailable = true;
        }
        const scenes = [...projectScenes(project), ...(recovery ? projectScenes(recovery.document) : [])];
        const ids = new Set(
          scenes
            .flatMap((scene) => [
              ...scene.surfaces.map((v) => v.materialVersionId),
              ...scene.fixtures.map((v) => v.materialVersionId),
            ])
            .filter(Boolean) as string[],
        );
        // Every version the scenes use, in one request, with each material's current version.
        let batch: VersionBatch = { versions: [], current: [] };
        if (ids.size)
          try {
            batch = await repo.materials.getVersions([...ids], { withCurrent: true });
          } catch (e) {
            if (!recovery) throw e;
          }
        const versions: Record<string, MaterialVersion> = {
          ...recovery?.versions,
          ...Object.fromEntries(batch.versions.map((version) => [version.id, version])),
        };
        if ([...ids].some((v) => !versions[v])) throw new Error('사용한 자재를 찾을 수 없어요.');
        if (operation.dead || currentScopeKey.current !== scopeKey) return;
        cloudCommittedContent.current = unavailable ? '' : projectContentKey(project);
        useEditor.getState().load(project);
        useEditor.getState().initializeUsage(versions);
        if (isGuest) {
          useEditor.getState().setEditing('after');
          useEditor.getState().setMode('after');
        }
        setLatest(batch.current);
        setMaterials(versions);
        if (recovery && scope) {
          const kind = unavailable ? 'unavailable' : inspectRecovery(recovery, project);
          if (kind === 'identical') await cloudRecovery.acknowledge(scope, recovery.document, project);
          else setRecoveryPrompt({ record: recovery, kind });
        }
        if (!operation.dead) setLoaded(true);
      } catch (e) {
        if (!operation.dead) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      operation.dead = true;
    };
  }, [id, ready, writable, scope, scopeKey, repositories, adminContext, isGuest]);
  const persistRecovery = useCallback(
    async (document?: ProjectDocument) => {
      if (!scope) return true;
      const project = document ?? useEditor.getState().project;
      const operation = session.current;
      if (!project || project.id !== id || !operation || operation.key !== scopeKey) return false;
      const content = projectContentKey(project);
      if (content === lastRecoveryContent.current) {
        if (!operation.dead && currentScopeKey.current === scopeKey)
          setRecoveryStatus('이 기기에 복구본 저장됨');
        return true;
      }
      try {
        await cloudRecovery.write(scope, project, materialsRef.current);
        if (!operation.dead && currentScopeKey.current === scopeKey) {
          lastRecoveryContent.current = content;
          if (useEditor.getState().project && projectContentKey(useEditor.getState().project!) === content)
            setRecoveryStatus('이 기기에 복구본 저장됨');
        }
        return true;
      } catch (e) {
        if (!operation.dead && currentScopeKey.current === scopeKey)
          setRecoveryStatus(
            `복구본 저장 실패 · ${e instanceof Error ? e.message : String(e)}. 현재 작업은 유지됩니다.`,
          );
        return false;
      }
    },
    [scope, scopeKey, id],
  );
  const saveOnce = useCallback(async () => {
    if (isGuest) return false;
    const operation = session.current;
    if (!writable || !operation || operation.dead || operation.key !== scopeKey || recoveryPromptRef.current)
      return false;
    const pending = pendingProjectSaves.get(scopeKey);
    if (pending) return pending;
    const run = async () => {
      const state = useEditor.getState(),
        project = state.project;
      if (!project || project.id !== id) return false;
      if (state.saveStatus === 'saved') return true;
      if (scope && projectContentKey(project) === cloudCommittedContent.current) {
        await persistRecovery(project);
        try {
          await cloudRecovery.acknowledge(scope, project, project);
        } catch {
          /* Preserve the draft on IDB failure. */
        }
        if (!operation.dead && currentScopeKey.current === scopeKey) {
          state.saved(project);
          lastSaveError.current = '';
          setError('');
          setRecoveryStatus('');
        }
        return true;
      }
      const sent = structuredClone(project);
      const previousSaveError = state.error;
      state.saving();
      if (scope) await persistRecovery(sent);
      if (operation.dead || currentScopeKey.current !== scopeKey || repositories !== operation.repo)
        return false;
      try {
        const result = await operation.repo.projects.save(sent, sent.storageRevision);
        // Persist successful server bookkeeping even if this editor has since closed.
        if (scope) {
          try {
            await cloudRecovery.acknowledge(scope, sent, result);
          } catch {
            /* A retained recovery is safer than dropping a valid server save. */
          }
        }
        if (operation.dead || currentScopeKey.current !== scopeKey || repositories !== operation.repo)
          return true;
        cloudCommittedContent.current = projectContentKey(result);
        useEditor.getState().saved(result);
        if (useEditor.getState().saveStatus === 'saved') {
          lastRecoveryContent.current = '';
          setRecoveryStatus('');
        }
        const clearedSaveError = lastSaveError.current;
        lastSaveError.current = '';
        setError((message) => (message === previousSaveError || message === clearedSaveError ? '' : message));
        return true;
      } catch (e) {
        if (operation.dead || currentScopeKey.current !== scopeKey || repositories !== operation.repo)
          return false;
        const message = e instanceof Error ? e.message : String(e);
        lastSaveError.current = message;
        useEditor.getState().failed(message);
        setError(message);
        if (
          adminContext &&
          e instanceof Error &&
          (e.name === 'StorageConflictError' || ('status' in e && e.status === 409))
        ) {
          setAdminConflict(true);
          setAdminServer(null);
        }
        // A revision conflict is never resolved by changing expectedStorageRevision.
        if (
          scope &&
          e instanceof Error &&
          (e.name === 'StorageConflictError' || ('status' in e && e.status === 409))
        ) {
          const current = useEditor.getState().project;
          if (current && (await persistRecovery(current))) {
            try {
              const record = await cloudRecovery.read(scope);
              if (record && !operation.dead) setRecoveryPrompt({ record, kind: 'conflict' });
            } catch {
              /* Current editor state remains available if IndexedDB is full. */
            }
          }
        }
        return false;
      }
    };
    const promise = run();
    pendingProjectSaves.set(scopeKey, promise);
    try {
      return await promise;
    } finally {
      if (pendingProjectSaves.get(scopeKey) === promise) pendingProjectSaves.delete(scopeKey);
    }
  }, [writable, id, scopeKey, scope, persistRecovery, repositories, adminContext, isGuest]);
  const scheduler = useMemo(
    () =>
      createSaveScheduler(saveOnce, {
        delayMs: 2000,
        maxWaitMs: 15000,
        retryOnChange: false,
      }),
    [saveOnce],
  );
  const checkpointGuest = useCallback(async () => {
    if (!isGuest) return false;
    const operation = session.current;
    const state = useEditor.getState();
    if (!operation || operation.dead || operation.repo.mode !== 'guest' || state.project?.id !== id)
      return false;
    try {
      const result = await operation.repo.projects.save(
        structuredClone(state.project),
        state.project.storageRevision,
      );
      if (!operation.dead && currentScopeKey.current === scopeKey) useEditor.getState().saved(result);
      return true;
    } catch (cause) {
      if (!operation.dead)
        setError(cause instanceof Error ? cause.message : '체험 초안을 보관하지 못했어요.');
      return false;
    }
  }, [isGuest, id, scopeKey]);
  const save = useCallback(
    () => (isGuest ? checkpointGuest() : scheduler.flush()),
    [isGuest, checkpointGuest, scheduler],
  );
  useEffect(() => {
    if (isGuest && loaded && st.saveStatus === 'dirty' && !st.draft) void checkpointGuest();
  }, [isGuest, loaded, st.project, st.saveStatus, st.draft, checkpointGuest]);
  useEffect(() => {
    if (isGuest) return;
    scheduler.start();
    return () => scheduler.dispose();
  }, [scheduler, isGuest]);
  useEffect(() => {
    if (isGuest || st.saveStatus !== 'dirty' || !loaded || !writable || recoveryPrompt) return;
    scheduler.changed();
  }, [st.project, st.saveStatus, scheduler, loaded, writable, recoveryPrompt, isGuest]);
  useEffect(() => {
    if (!scope || !loaded || !writable || recoveryPrompt || st.saveStatus === 'saved') return;
    setRecoveryStatus('복구본 저장 대기');
    const timer = setTimeout(() => {
      void persistRecovery();
    }, 500);
    return () => clearTimeout(timer);
  }, [scope, st.project, st.saveStatus, loaded, writable, persistRecovery, recoveryPrompt]);
  useEffect(
    () =>
      registerStorageTransitionGuard(async () => {
        if (!loaded || !writable) return true;
        if (!flushMaterialUsageInputs()) return false;
        useEditor.getState().commit();
        if (recoveryPromptRef.current) {
          // The untouched recovery is already durable; do not replace it while leaving.
          return confirm('복구본은 이 계정의 기기 저장소에 보관됩니다. 지금 작업 공간을 나갈까요?');
        }
        if (await save()) return true;
        if (scope && !(await persistRecovery())) return false;
        return confirm(
          scope
            ? '클라우드 저장에 실패했어요. 이 기기의 복구본은 같은 계정으로 다시 열 수 있어요. 나갈까요?'
            : '저장하지 못한 변경이 있어요. 그래도 나갈까요?',
        );
      }),
    [loaded, writable, save, scope, persistRecovery],
  );
  useEffect(
    () =>
      registerAccountChangeCheckpoint(async () => {
        if (!loaded) return;
        if (adminContext) {
          scheduler.dispose();
          if (session.current) session.current.dead = true;
          applyRequest.current++;
          roomRequest.current++;
          setLoaded(false);
          setMaterials({});
          setLatest([]);
          setAdminServer(null);
          useEditor.setState({ project: null, draft: null, selection: null, saveStatus: 'saved', error: '' });
          return;
        }
        if (!scope) return;
        const operation = session.current;
        scheduler.dispose();
        if (operation) operation.dead = true;
        applyRequest.current++;
        roomRequest.current++;
        if (!flushMaterialUsageInputs())
          throw new Error(
            '입력 중인 값이 유효하지 않아 작업을 정리하지 못했어요. 이전 계정으로 돌아가 확인해 주세요.',
          );
        useEditor.getState().commit();
        const current = useEditor.getState();
        if (!recoveryPromptRef.current && current.project && current.saveStatus !== 'saved') {
          if (!(await persistRecovery(structuredClone(current.project))))
            throw new Error(
              '이전 계정의 복구본을 저장하지 못했어요. 현재 메모리 작업은 보존했으며 추가 저장을 중단합니다.',
            );
        }
        // Clear private pixels through CanvasWorkspace unmount and clear the shared editor store.
        // Durable recovery/asset caches stay in their original account namespace.
        setLoaded(false);
        setMaterials({});
        setLatest([]);
        setRecoveryPrompt(null);
        setRecoveryArchives([]);
        useEditor.setState({ project: null, draft: null, selection: null, saveStatus: 'saved', error: '' });
      }),
    [loaded, scope, scheduler, persistRecovery, adminContext],
  );
  useEffect(() => {
    if (!loaded || !writable) return;
    const operation = session.current;
    const onHistoryNavigation = () => {
      if (!flushMaterialUsageInputs()) return;
      useEditor.getState().commit();
      void save();
    };
    window.addEventListener('popstate', onHistoryNavigation);
    return () => {
      window.removeEventListener('popstate', onHistoryNavigation);
      const current = useEditor.getState(),
        project = current.project;
      if (
        !operation ||
        !project ||
        project.id !== id ||
        current.saveStatus === 'saved' ||
        recoveryPromptRef.current
      )
        return;
      const sent = structuredClone(project);
      if (scope) {
        // SPA history navigation cannot await an effect cleanup; start a durable local write immediately.
        // No request is sent using a possibly changed account cookie.
        void cloudRecovery.write(scope, sent, materialsRef.current).catch(() => {});
        return;
      }
      // Administrator drafts stay in memory; never save after unmount/account changes.
    };
  }, [loaded, writable, id, scope, save]);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (useEditor.getState().saveStatus !== 'saved') {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!loaded || !ready || e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (isGuest && (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 's' || e.code === 'KeyS')) {
        e.preventDefault();
        setRoomViewerOpen(false);
        setRoomOpen(false);
        requireLogin('정식 저장');
        return;
      }
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest('input,textarea,select,[role="textbox"],[role="combobox"]'))
      )
        return;
      if (roomViewerOpen || designsOpen || comparisonOpen || legacyOpen) return;
      if (referenceOpen) {
        if (e.key === 'Escape') setReferenceOpen(false);
        return;
      }
      if (roomOpen) {
        if (e.key === 'Escape') {
          roomRequest.current++;
          setRoomOpen(false);
        }
        return;
      }
      // Dialogs own their shortcuts; never undo the project behind a form or preview.
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      const modifier = (e.ctrlKey || e.metaKey) && !e.altKey;
      // Physical keys keep the shortcuts available when a Korean keyboard layout is active.
      const letter = e.key.toLowerCase();
      const usePhysicalKey = !/^[a-z]$/.test(letter);
      const undoKey = letter === 'z' || (usePhysicalKey && e.code === 'KeyZ');
      const redoKey = letter === 'y' || (usePhysicalKey && e.code === 'KeyY');
      if (modifier && (undoKey || (redoKey && !e.shiftKey))) {
        e.preventDefault();
        const current = useEditor.getState();
        if (!writable || current.draft || detectionStatus) return;
        if (redoKey || e.shiftKey) current.redo();
        else current.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (requireLogin('정식 저장')) return;
        void save();
      }
      // Delete (Backspace on Mac keyboards) removes the selected product, region or wall feature, or
      // clears the selected surface's tile, exactly like the inspector buttons; Ctrl+Z restores either.
      if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const current = useEditor.getState();
        if (!writable || current.draft || detectionStatus || current.mode !== 'after') return;
        if (current.pendingRegion) {
          e.preventDefault();
          current.setPendingRegion(null);
          return;
        }
        const selected = current.project ? getEditingScene(current.project, current.editing) : undefined;
        const fixture = selected?.fixtures.find((item) => item.id === current.selection);
        const surface = selected?.surfaces.find((item) => item.id === current.selection);
        const feature = selected?.wallFeatures?.find((item) => item.id === current.selection);
        if (feature) {
          e.preventDefault();
          current.change((scene) => removeWallFeature(scene, feature.id));
        } else if (fixture && !fixture.locked) {
          e.preventDefault();
          current.removeFixture(fixture.id);
        } else if (surface?.region) {
          e.preventDefault();
          current.removeSurface(surface.id);
        } else if (surface?.materialVersionId) {
          e.preventDefault();
          current.change((scene) => {
            const target = scene.surfaces.find((item) => item.id === surface.id);
            if (target) delete target.materialVersionId;
          });
        }
        return;
      }
      if (e.key === 'Escape') {
        applyRequest.current++;
        setDetectionStatus('');
        setCatalogOpen(false);
        setInspectorOpen(false);
        useEditor.getState().setTool('select');
        useEditor.getState().cancel();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [
    save,
    requireLogin,
    isGuest,
    loaded,
    ready,
    writable,
    detectionStatus,
    roomOpen,
    roomViewerOpen,
    referenceOpen,
    designsOpen,
    comparisonOpen,
    legacyOpen,
  ]);
  const scene = st.draft || (st.project ? getEditingScene(st.project, st.editing) : undefined);
  const layouts = useFixtureLayouts(repositories.materials.fixtureLayouts, layoutsOpen, scopeKey);
  const layoutDisabledReason = layoutBlockedReason({
    writable,
    before: st.editing === 'before',
    hasRoom: !!scene?.room,
  });
  async function leave(path: string) {
    if (!flushMaterialUsageInputs()) return;
    useEditor.getState().commit();
    if (recoveryPromptRef.current) {
      if (!confirm('복구본을 보관한 채 프로젝트 목록으로 나갈까요?')) return;
    } else if (!(await save())) {
      if (scope && !(await persistRecovery())) return;
      if (
        !confirm(
          scope
            ? '클라우드 저장에 실패했어요. 복구본은 이 기기에 보관돼요. 그래도 나갈까요?'
            : '저장하지 못한 변경이 있어요. 그래도 나갈까요?',
        )
      )
        return;
    }
    router.push(path === '/' && adminContext ? '/admin/projects' : path);
  }
  function downloadRecovery(record: ProjectRecovery) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(record)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${record.document.name}-복구데이터.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function resolveRecovery(action: 'resume' | 'server' | 'copy') {
    const prompt = recoveryPromptRef.current,
      operation = session.current;
    if (!prompt || !scope || !operation || recoveryBusy) return;
    setRecoveryBusy(true);
    try {
      if (action === 'resume') {
        if (prompt.kind === 'conflict') return;
        const document = structuredClone(prompt.record.document);
        useEditor.getState().load(document);
        useEditor.setState({ saveStatus: 'dirty' });
        setMaterials((previous) => ({ ...previous, ...prompt.record.versions }));
        lastRecoveryContent.current = projectContentKey(document);
        setRecoveryStatus('이 기기에 복구본 저장됨');
        scheduler.start();
        setRecoveryPrompt(null);
      } else if (action === 'server') {
        const server = await operation.repo.projects.load(id);
        const versions = await withSceneVersions(operation.repo, materialsRef.current, server);
        if (operation.dead || currentScopeKey.current !== scopeKey) return;
        await cloudRecovery.archive(scope, prompt.kind === 'conflict' ? 'conflict' : 'dismissed');
        setRecoveryArchives(await cloudRecovery.archives(scope));
        cloudCommittedContent.current = projectContentKey(server);
        useEditor.getState().load(server);
        setMaterials(versions);
        scheduler.start();
        lastSaveError.current = '';
        setRecoveryPrompt(null);
        setRecoveryStatus('이전 복구본은 이 기기에 별도 보관됨');
        setError('');
      } else {
        // Keep a stable creation ID when retrying a lost response.
        recoveryCopy.current ??= duplicateProjectDocument(prompt.record.document);
        recoveryCopy.current.name = (prompt.record.document.name + ' · 복구본').slice(0, 200);
        const copy = await operation.repo.projects.create(recoveryCopy.current);
        if (operation.dead || currentScopeKey.current !== scopeKey) return;
        await cloudRecovery.archive(scope, 'conflict');
        useEditor.setState({ saveStatus: 'saved' });
        setRecoveryPrompt(null);
        router.push('/projects/' + copy.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!operation.dead) setRecoveryBusy(false);
    }
  }
  async function analyzePhoto(source: Scene, request: number) {
    if (isGuest) throw new Error('사진 AI 분석은 로그인 후 사용할 수 있어요.');
    const photoId = source.backgroundAssetId || source.previewAssetId;
    const asset = await repositories.assets.get(photoId);
    if (asset.kind === 'product-mesh') throw new Error('제품 사진에는 이미지 자산이 필요해요.');
    let pending = detectedPhotos.current.get(photoId);
    if (!pending) {
      pending = (async () => {
        const { segmentRoom } = await import('@/lib/segmentation');
        return segmentRoom(
          asset.blob,
          (message: string) => {
            if (applyRequest.current === request) setDetectionStatus(message);
          },
          {
            // Only the first analysis in this tab loads the bundled model; later ones reuse it.
            onModelProgress: (event) => {
              if (applyRequest.current === request) detectionModel.push(event);
            },
          },
        );
      })();
      detectedPhotos.current.set(photoId, pending);
      void pending.catch(() => detectedPhotos.current.delete(photoId));
    }
    const masks = await pending;
    const geometry = await analyzeWallGeometry(
      asset.blob,
      masks,
      source.surfaces.find((s) => s.kind === 'floor')?.quad,
    );
    const detected = detectSurfaces({
      width: masks.width,
      height: masks.height,
      wallMask: masks.wall,
      floorMask: masks.floor,
      wallSeams: geometry.wallSeams,
    });
    return { ...detected, geometry, warnings: [...detected.warnings, ...geometry.warnings] };
  }
  /** A drawer card: its whole version is read now (once), then applied as before. */
  async function pickMaterial(card: MaterialCard) {
    if (!writable) return;
    setPicking(card.versionId);
    try {
      let version: MaterialVersion | undefined = materialsRef.current[card.versionId];
      if (!version) {
        const batch = await repositories.materials.getVersions([card.versionId], { withCurrent: true });
        version = batch.versions[0];
        if (!version) throw new Error('자재 정보를 불러오지 못했어요. 목록을 다시 열어 주세요.');
        const picked = version;
        materialsRef.current = { ...materialsRef.current, [picked.id]: picked };
        setMaterials((previous) => ({ ...previous, [picked.id]: picked }));
        setLatest((previous) => [
          ...previous.filter(
            (entry) => !batch.current.some((item) => item.material.id === entry.material.id),
          ),
          ...batch.current,
        ]);
      }
      await applyMaterial(version);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPicking('');
    }
  }
  async function applyMaterial(m: MaterialVersion) {
    if (!writable || !scene || !activeDesign) return;
    const request = ++applyRequest.current;
    setError('');
    setDetectionStatus('');
    if (m.category === 'tile') {
      const captured = useEditor.getState();
      const project = captured.project;
      if (!project || captured.draft) return;
      const source = getEditingScene(project, captured.editing);
      // A partial tile just drawn is the place to put it, and enters the scene with this tile.
      const pending = captured.pendingRegion;
      const selected = pending ?? source.surfaces.find((surface) => surface.id === captured.selection);
      const kind = tab === 'fixtures' ? selected?.kind || (m.usage === 'wall' ? 'wall' : 'floor') : tab;
      if (m.usage !== 'both' && m.usage !== kind) {
        setError('선택한 면에 사용할 수 없는 타일이에요. 벽·바닥 용도를 확인하세요.');
        return;
      }
      if (!m.textureAssetIds.length) {
        setError('이 자재에는 타일 한 장의 텍스처를 먼저 등록해 주세요.');
        return;
      }
      const targets =
        selected?.kind === kind ? [selected] : source.surfaces.filter((s) => s.kind === kind && !s.region);
      const additions: typeof targets = [];
      const currentRequest = () => {
        const current = useEditor.getState();
        return (
          applyRequest.current === request &&
          current.project?.id === project.id &&
          current.project.editRevision === project.editRevision &&
          current.project.activeDesignId === project.activeDesignId &&
          current.selection === captured.selection &&
          current.pendingRegion === pending &&
          current.editing === captured.editing &&
          !current.draft
        );
      };
      try {
        if (!targets.length) {
          if (requireLogin('사진 AI 분석')) return;
          st.setTool('select');
          setDetectionNotice('');
          detectionModel.reset();
          setDetectionStatus('사진에서 벽과 바닥을 찾을 준비를 하고 있어요…');
          const detected = await analyzePhoto(source, request);
          if (!currentRequest()) return;
          additions.push(
            ...applyWallGeometry(detected.surfaces, detected.geometry)
              .filter((candidate) => !source.surfaces.some((s) => s.kind === candidate.kind))
              .sort((a, b) => Number(b.kind === kind) - Number(a.kind === kind))
              .slice(0, Math.max(0, 100 - source.surfaces.length)),
          );
          targets.push(...additions.filter((surface) => surface.kind === kind));
          if (!targets.length) {
            setError(
              `${kind === 'wall' ? '벽' : '바닥'} 영역을 찾지 못했어요. 사진으로 비교 공간을 만들거나 기본 공간에서 작업해 주세요.`,
            );
            return;
          }
          setDetectionNotice(
            `${kind === 'wall' ? '벽' : '바닥'} 영역을 자동으로 찾아 적용했어요. 선택한 자재를 바꾸며 비교할 수 있어요.${detected.warnings.length ? ' ' + detected.warnings.join(' ') : ''}`,
          );
        }
        if (!currentRequest()) return;
        const targetIds = new Set(targets.map((surface) => surface.id));
        st.change((s) => {
          s.surfaces.push(...additions);
          if (pending) s.surfaces.push(structuredClone(pending));
          for (const sf of s.surfaces)
            if (targetIds.has(sf.id)) {
              sf.materialVersionId = m.id;
              sf.tile.groutWidth = m.defaultGroutWidth;
              sf.tile.groutColor = m.defaultGroutColor;
              sf.tile.pattern = m.defaultPattern;
            }
        });
        if (pending) useEditor.getState().select(pending.id);
      } catch (e) {
        if (currentRequest())
          setError(`영역을 자동으로 찾지 못했어요. ${e instanceof Error ? e.message : String(e)}`);
        return;
      } finally {
        if (applyRequest.current === request) setDetectionStatus('');
      }
    } else {
      if (!m.views.length) {
        setError('배치용 제품 이미지를 등록해 주세요.');
        return;
      }
      const captured = useEditor.getState();
      const previous =
        captured.editing === 'before' ? scene.fixtures.find((f) => f.id === captured.selection) : undefined;
      if (previous?.locked) {
        setError('잠긴 모형은 잠금을 해제한 뒤 교체해 주세요.');
        return;
      }
      const fixtureId = previous?.id || crypto.randomUUID();
      setDetectionNotice('');
      // The face comes first, then the photo that suits it: a product replaced keeps its face, a new
      // one stands where the selected surface or its installation says (the floor, else a wall).
      const sf =
        scene.surfaces.find((s) => s.id === st.selection) ||
        scene.surfaces.find((s) => s.kind === (m.installation === 'wall' ? 'wall' : 'floor'));
      const face: RoomFace =
        previous?.roomPlacement?.face ??
        (m.installation === 'floor'
          ? 'floor'
          : sf?.roomFace && sf.roomFace !== 'floor'
            ? sf.roomFace
            : 'back');
      // Without a room (an older 2D scene) there is no face: the usual photo (정면 first).
      const picked = scene.room
        ? getPlacementViewIndex(m, face)
        : { index: getPreferredProductViewIndex(m), missing: undefined };
      const viewIndex = picked.index;
      const view = m.views[viewIndex];
      if (!view)
        throw new Error(
          '이 제품은 방 화면에 쓸 방향 사진이 없어요. 자재 관리에서 정면 사진을 등록해 주세요.',
        );
      const asset = await repositories.assets.get(view.assetId);
      if (asset.kind === 'product-mesh') throw new Error('제품 사진에는 이미지 자산이 필요해요.');
      if (
        useEditor.getState().project?.id !== id ||
        useEditor.getState().project?.editRevision !== captured.project?.editRevision ||
        useEditor.getState().project?.activeDesignId !== captured.project?.activeDesignId ||
        useEditor.getState().editing !== captured.editing ||
        useEditor.getState().selection !== captured.selection ||
        !!useEditor.getState().draft ||
        applyRequest.current !== request
      )
        return;
      let width = 0.24;
      let position = { x: 0.5, y: 0.77 };
      if (sf) {
        position = {
          x: sf.quad.reduce((a, p) => a + p.x, 0) / 4,
          y: sf.quad.reduce((a, p) => a + p.y, 0) / 4,
        };
        if (sf.calibrated) {
          const h = homography(
            [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ],
            sf.quad,
          );
          const a = transformPoint(h, { x: 0.5, y: 0.5 }),
            b = transformPoint(h, { x: 0.5 + m.widthMm / sf.widthMm, y: 0.5 });
          width = Math.max(
            0.03,
            Math.min(0.8, Math.hypot(b.x - a.x, ((b.y - a.y) * scene.imageHeight) / scene.imageWidth)),
          );
        }
      }
      const roomPlacement = scene.room ? await createRoomPlacement(m, asset, face) : undefined;
      if (
        useEditor.getState().project?.id !== id ||
        useEditor.getState().project?.editRevision !== captured.project?.editRevision ||
        useEditor.getState().project?.activeDesignId !== captured.project?.activeDesignId ||
        useEditor.getState().editing !== captured.editing ||
        useEditor.getState().selection !== captured.selection ||
        !!useEditor.getState().draft ||
        applyRequest.current !== request
      )
        return;
      let slot: FreeSlot | undefined;
      st.change((s) => {
        const fixture = createPlacedFixture({
          id: fixtureId,
          material: m,
          viewIndex,
          view,
          position,
          width,
          height: (((width * scene.imageWidth) / scene.imageHeight) * asset.height) / asset.width,
          roomPlacement,
        });
        if (previous?.roomPlacement && fixture.roomPlacement)
          Object.assign(fixture.roomPlacement, {
            face: previous.roomPlacement.face,
            u: previous.roomPlacement.u,
            v: previous.roomPlacement.v,
            scale: previous.roomPlacement.scale,
            // The new product stays against the wall the old one was against (at its own depth).
            ...(previous.roomPlacement.againstWall ? { againstWall: true as const } : {}),
          });
        else if (s.room && fixture.roomPlacement) {
          // A new product goes where no other product on its face stands: a floor product against the
          // wall behind it first, along that wall; else the default place when free. Its box is the
          // one the room draws (a photo facing a side wall has its depth across), as its neighbours'.
          const versions = { ...materialsRef.current, [m.id]: m };
          const box = fixtureSlotBox(fixture, versions)!,
            obstacles = slotObstacles(s, fixture.roomPlacement.face, materialsRef.current, [fixtureId]);
          const atWall =
            fixture.roomPlacement.face === 'floor'
              ? freeWallSlot(s.room, fixture, versions, box, obstacles)
              : undefined;
          slot = atWall ?? findFreeSlot(s.room, fixture.roomPlacement.face, box, obstacles);
          fixture.roomPlacement.u = slot.u;
          fixture.roomPlacement.v = slot.v;
          if (atWall) fixture.roomPlacement.againstWall = true;
        }
        if (s.room)
          projectRoomFixture(
            s.room,
            fixture,
            s.imageWidth / s.imageHeight,
            undefined,
            viewDirection(view.direction) ?? '정면',
          );
        if (previous) s.fixtures = s.fixtures.map((item) => (item.id === previous.id ? fixture : item));
        else s.fixtures.push(fixture);
      });
      st.select(fixtureId);
      st.setTool('select');
      // What was decided for the person: the photo that stood in for the missing one, a full face.
      const notes = [
        picked.missing
          ? `‘${picked.missing}’ 각도 사진이 없어 ‘${readProductDirection(view.direction).name}’ 사진으로 놓았어요.`
          : '',
        (slot as FreeSlot | undefined)?.status === 'crowded'
          ? '놓을 자리가 없어 겹쳐 놓았어요. 위치를 옮겨 주세요.'
          : '',
      ].filter(Boolean);
      if (notes.length) setDetectionNotice(notes.join(' '));
    }
    st.setMode('after');
    setCatalogOpen(false);
  }
  /**
   * Places a 기본 배치: every material and photo is read first, then one change (one undo step, one
   * save). The products not locked make way (src/lib/fixture-layouts.ts).
   */
  async function applyLayout(layout: PublicLayout, placements: PublicPlacement[]) {
    const captured = useEditor.getState();
    const project = captured.project;
    const room = scene?.room;
    if (!writable || !room || !activeDesign || !project || captured.draft || captured.editing === 'before')
      return;
    const request = ++applyRequest.current;
    setError('');
    setDetectionStatus('');
    setDetectionNotice('');
    setPlacingLayout(layout.id);
    const stale = () => {
      const current = useEditor.getState();
      return (
        applyRequest.current !== request ||
        current.project?.id !== project.id ||
        current.project.editRevision !== project.editRevision ||
        current.project.activeDesignId !== project.activeDesignId ||
        current.editing !== captured.editing ||
        !!current.draft
      );
    };
    try {
      const reading = await prepareLayoutItems(layout, placements, materialsRef.current, repositories);
      if (stale()) return;
      const { prepared, read, otherPhoto, missing, materials: known, current: latestVersions } = reading;
      // The store must know the new materials before the change, or a product against a wall is not
      // drawn there until the next change (room-editing.ts reprojectFixture).
      materialsRef.current = known;
      setMaterials((previous) => ({ ...previous, ...read }));
      if (latestVersions.length)
        setLatest((previous) => [
          ...previous.filter(
            (entry) => !latestVersions.some((item) => item.material.id === entry.material.id),
          ),
          ...latestVersions,
        ]);
      useEditor.getState().initializeUsage(known);
      let placed: ReturnType<typeof placeLayout> | undefined;
      let replaced = 0;
      st.change((s) => {
        if (!s.room) return;
        const kept = keptByLayout(s.fixtures);
        replaced = s.fixtures.length - kept.length;
        placed = placeLayout({
          room: s.room,
          aspect: s.imageWidth / s.imageHeight,
          registeredRoom: layout.room,
          items: prepared,
          kept,
          materials: known,
          newId: () => crypto.randomUUID(),
          ...trialLayoutMeasure(),
        });
        s.fixtures = [...kept, ...placed.fixtures];
      });
      st.select(null);
      st.setTool('select');
      st.setMode('after');
      setCatalogOpen(false);
      const result = placed as ReturnType<typeof placeLayout> | undefined;
      const notes = layoutNotes({
        replaced,
        missing,
        otherPhoto,
        tooBig: result?.tooBig ?? [],
        crowded: result?.crowded ?? [],
      });
      if (notes.length) setDetectionNotice(notes.join(' '));
    } catch (e) {
      if (!stale()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPlacingLayout('');
    }
  }
  async function resizeRoom(room: RoomDefinition) {
    const captured = useEditor.getState();
    const project = captured.project;
    if (!writable || !project?.shared.baseline.room || captured.draft) return;
    const request = ++roomRequest.current;
    const current = () =>
      roomRequest.current === request &&
      useEditor.getState().project?.id === project.id &&
      useEditor.getState().project?.editRevision === project.editRevision;
    const structureError = projectWallFeatureResizeError(project, room);
    if (structureError) throw new Error(structureError);
    const image = await renderRoomBackground(room);
    if (!current()) return;
    const { original, preview } = await importImage(
      new File([image.blob], '기본 공간.png', { type: 'image/png' }),
      'original',
      repositories.assets,
    );
    if (!current()) return;
    const background = {
      originalAssetId: original.id,
      previewAssetId: preview.id,
      imageWidth: original.width,
      imageHeight: original.height,
    };
    useEditor.getState().resizeAll(room, background);
    setRoomOpen(false);
    setDetectionNotice(
      isGuest
        ? '공간 크기를 바꿨어요. 타일과 제품 배치를 확인해 주세요.'
        : 'Before와 모든 시안의 공간 크기·자재 수량·금액을 함께 맞췄어요. 공간 크기 설정에서 변경 직전 전체 복원을 할 수 있어요.',
    );
  }
  async function captureExport(
    outputFormat: 'image/png' | 'image/jpeg',
    comparison: boolean,
    maxEdge = 4096,
    /** Receives the exact snapshot (and 3D fixture boxes) behind this capture, for AI grounding. */
    inspect?: (capture: Omit<FluxCaptureSource, 'blob' | 'reader'>) => void,
    /** Photo downloads average several samples in the 3D view; AI input stays one frame. */
    photo?: {
      onProgress: (done: number, total: number) => void;
      signal: AbortSignal;
      effects: boolean;
    },
  ): Promise<Blob> {
    if (isGuest) throw new Error('이미지 출력은 로그인 후 사용할 수 있어요.');
    if (!scene || !st.project || (!renderer.current && !roomContext))
      throw new Error('내보낼 공간이 아직 준비되지 않았어요.');
    try {
      const edge = Math.min(maxEdge, Math.max(scene.imageWidth, scene.imageHeight));
      const w = edge,
        h = edge;
      const snapshot = {
        scene: structuredClone(getActiveScene(st.project)),
        beforeScene: structuredClone(st.project.shared.comparison?.before ?? st.project.shared.baseline),
        materials: structuredClone(materials),
        // Downloads, previews and the FLUX input show the photo's light as the editor does.
        ...(photoLight ? { lighting: photoLight } : {}),
      };
      let blob: Blob;
      if (roomContext) {
        const [{ RoomViewerRenderer, ROOM_PHOTO_EXPORT_QUALITY }, { PHOTO_EFFECTS }] = await Promise.all([
          import('@/lib/room-viewer/renderer'),
          import('@/lib/room-viewer/photo-effects'),
        ]);
        const roomRenderer = new RoomViewerRenderer();
        try {
          await roomRenderer.setSnapshot(snapshot, assetReader, {
            fitScenes: structuredClone(roomContext.fitScenes),
          });
          blob = await roomRenderer.export(roomContext.view, {
            format: outputFormat === 'image/png' ? 'png' : 'jpeg',
            mode: comparison ? 'compare' : 'after',
            longEdge: edge,
            ...(photo
              ? {
                  quality: ROOM_PHOTO_EXPORT_QUALITY,
                  onProgress: photo.onProgress,
                  signal: photo.signal,
                  ...(photo.effects ? { effects: PHOTO_EFFECTS } : {}),
                }
              : {}),
          });
          // Same renderer and view as the export; only the aspect ratio matters for normalised boxes.
          if (inspect && !comparison)
            inspect({
              snapshot,
              boxes: roomRenderer.fixtureBounds(
                snapshot.scene.imageWidth,
                snapshot.scene.imageHeight,
                roomContext.view,
              ),
              // The export's framing at its size (the mask only has to share the aspect ratio).
              regions: roomRenderer.regionMask(
                Math.min(edge, (edge * snapshot.scene.imageWidth) / snapshot.scene.imageHeight),
                Math.min(edge, (edge * snapshot.scene.imageHeight) / snapshot.scene.imageWidth),
                roomContext.view,
              ),
            });
        } finally {
          roomRenderer.dispose();
        }
      } else {
        let regions: FluxCaptureSource['regions'];
        blob = await renderer.current!.exportImage(
          snapshot,
          w,
          h,
          outputFormat,
          comparison,
          inspect && !comparison ? (mask) => (regions = mask) : undefined,
        );
        inspect?.({ snapshot, ...(regions ? { regions } : {}) });
      }
      return blob;
    } finally {
      const pw = Math.min(2048, scene.imageWidth);
      renderer.current?.render(
        pw,
        Math.round((pw * scene.imageHeight) / scene.imageWidth),
        st.mode,
        st.split,
      );
    }
  }
  /** The After as the AI input draws it (also the live direction preview's snapshot). */
  function aiSnapshot() {
    const project = st.project!;
    return {
      scene: structuredClone(getActiveScene(project)),
      beforeScene: structuredClone(project.shared.comparison?.before ?? project.shared.baseline),
      materials: structuredClone(materials),
      ...(photoLight ? { lighting: photoLight } : {}),
    };
  }
  /**
   * The live 3D view the user turns in the dialog: the same renderer class, snapshot and photo
   * choice as the capture below, so its picture is the input's composition.
   */
  async function prepareAiPreview(): Promise<AiPreview> {
    if (!st.project) throw new Error('내보낼 공간이 아직 준비되지 않았어요.');
    const { RoomViewerRenderer } = await import('@/lib/room-viewer/renderer');
    const renderer = new RoomViewerRenderer();
    try {
      await renderer.setSnapshot(aiSnapshot(), assetReader, { background: FLUX_BACKDROP });
    } catch (error) {
      renderer.dispose();
      throw error;
    }
    // The picker labels the view itself; the canvas is only its picture.
    renderer.canvas.setAttribute('aria-hidden', 'true');
    return {
      canvas: renderer.canvas,
      render: (width, height, view) => void renderer.render(width, height, view, 'after'),
      notes: () => renderer.viewNotes('after'),
      dispose: () => renderer.dispose(),
    };
  }
  /**
   * The AI conversion's input: one plain After frame from the dialog's outside orbit camera, drawn
   * by the 3D viewer for every project with room dimensions (near walls cut away, a plain white
   * backdrop the result gets back afterwards), with the fixture boxes and face mask from the same
   * camera. A scene without a room keeps the 2D front composite. The renderer lives only for this
   * capture; the editor, previews and downloads are untouched.
   */
  async function captureAiInput(
    /** The dialog's camera (the AI orbit); none for a scene without a room. */
    view?: RoomViewState,
    /** The composite export: also the room/fixture layers, with photos chosen by angle. */
    composite?: boolean,
    /** The per-product export: also each repaintable product's close-up and its photo. */
    refine?: boolean,
  ): Promise<FluxCaptureSource> {
    if (isGuest) throw new Error('이미지 출력은 로그인 후 사용할 수 있어요.');
    if (!st.project) throw new Error('내보낼 공간이 아직 준비되지 않았어요.');
    const after = getActiveScene(st.project);
    const room = fluxRoom(after, st.project.shared.comparison?.before ?? st.project.shared.baseline);
    if (!room || !view) {
      let inspected: Omit<FluxCaptureSource, 'blob' | 'reader'> | undefined;
      // The same render gives the scene facts (and 3D fixture boxes) sent with the image.
      const blob = await captureExport('image/png', false, 1024, (capture) => {
        inspected = capture;
      });
      if (!inspected) throw new Error('AI 변환에 쓸 장면 정보를 만들지 못했어요.');
      return { blob, reader: assetReader, ...inspected };
    }
    const snapshot = aiSnapshot();
    const { imageWidth: width, imageHeight: height } = snapshot.scene;
    const edge = Math.min(1024, Math.max(width, height));
    const [{ RoomViewerRenderer }, { VIEWER_CEILING_COLOR }] = await Promise.all([
      import('@/lib/room-viewer/renderer'),
      import('@/lib/room-viewer/ceiling'),
    ]);
    const roomRenderer = new RoomViewerRenderer();
    try {
      // The orbit fits this design's Before and After (as the dialog's preview does), so the other
      // designs need not be prepared. The composite export shows each product photo nearest the
      // camera's angle (this capture only).
      await roomRenderer.setSnapshot(snapshot, assetReader, { background: FLUX_BACKDROP });
      // One frame, no photo look: stage 3 found averaged samples made no difference to FLUX.
      const blob = await roomRenderer.export(view, { format: 'png', mode: 'after', longEdge: edge });
      const regions = roomRenderer.regionMask(
        Math.min(edge, (edge * width) / height),
        Math.min(edge, (edge * height) / width),
        view,
      );
      const layers = composite ? roomRenderer.exportLayers(view, { longEdge: edge }) : undefined;
      // Today's method: the room behind the fixtures (never sent), for finishing the result on the
      // fixture outline the model drew (fixture-outline.ts). Without it the render's outline is used.
      let behind: FluxCaptureSource['behind'];
      if (!composite)
        try {
          const own = roomRenderer.exportLayers(view, { longEdge: edge });
          behind = {
            image: { width: own.width, height: own.height, data: own.shadowed },
            regions: roomRenderer.regionMask(regions.width, regions.height, view, { withoutFixtures: true }),
          };
          // The same room with less gloss: the walls' light without the glossy tiles' reflection of
          // the ceiling light, for the finishing steps (docs/wall-glare-20261121.md). Never sent.
          try {
            const soft = roomRenderer.exportLayers(view, { longEdge: edge, roughness: GLARE_SOFT_ROUGHNESS });
            behind.soft = { width: soft.width, height: soft.height, data: soft.shadowed };
          } catch {
            // Without it the walls' light comes from the room as drawn.
          }
        } catch {
          behind = undefined;
        }
      // Each repaintable product alone, large, from the very camera of the frame above; the real
      // product's photo goes with it (read from the saved assets, never from the room).
      let refined: FluxCaptureSource['refine'];
      if (refine && layers) {
        const targets = refineTargets(snapshot).slice(0, REFINE_MAX_PRODUCTS);
        const crops = roomRenderer.exportProductCrops(view, {
          frame: { width: layers.width, height: layers.height },
          longEdge: REFINE_CROP_EDGE,
          margin: REFINE_MARGIN,
          ids: targets.map((target) => target.id),
        });
        const references: Record<string, Blob> = {};
        for (const target of targets) {
          if (!target.referenceAssetId || !crops.some((crop) => crop.id === target.id)) continue;
          try {
            const asset = await assetReader(target.referenceAssetId);
            if (asset) references[target.id] = await prepareReferenceImage(asset.blob);
          } catch {
            // No photo for this product: it is repainted from its render alone.
          }
        }
        refined = { crops, references };
      }
      const boxes = roomRenderer.fixtureBounds(width, height, view);
      // Where each region is in the frame, for the prompt to say so.
      const surfaceBoxes = roomRenderer.surfaceBounds(
        width,
        height,
        view,
        snapshot.scene.surfaces.filter((surface) => surface.region).map((surface) => surface.id),
      );
      // The same frame with every joint wide enough to see in the model input (an extra render,
      // never sent): after the answer it tells which faces' joints the model moved (joints.ts).
      let joints: Blob | undefined;
      const frame = {
        width: Math.min(edge, (edge * width) / height),
        height: Math.min(edge, (edge * height) / width),
      };
      if (snapshot.scene.room)
        try {
          roomRenderer.render(frame.width, frame.height, view, 'after');
          const perMm = inputPxPerMm(
            (face, u, v) => roomRenderer.faceToFrame(face, u, v),
            snapshot.scene.room,
            frame,
            fluxInputLayout(frame.width, frame.height).scale,
          );
          const widened = new RoomViewerRenderer();
          try {
            await widened.setSnapshot(widenJoints(snapshot, widenedJointMm(perMm)), assetReader, {
              background: FLUX_BACKDROP,
            });
            joints = await widened.export(view, { format: 'png', mode: 'after', longEdge: edge });
          } finally {
            widened.dispose();
          }
        } catch {
          // Without it the result is shown as the model drew it (no joints put back).
          joints = undefined;
        }
      return {
        blob,
        reader: assetReader,
        snapshot,
        boxes,
        surfaceBoxes,
        regions,
        ...(visibleCeiling(regions) ? { ceiling: VIEWER_CEILING_COLOR } : {}),
        ...(view.projection === 'room-orbit' ? { cutaway: true } : {}),
        // Which side the camera looks from, so the text says where a product faces as the image shows.
        ...(view.projection === 'room-orbit' && view.orbit ? { azimuth: view.orbit.azimuth } : {}),
        // Same renderer, camera and pixel grid as the frame above.
        ...(layers ? { layers } : {}),
        ...(refined ? { refine: refined } : {}),
        ...(joints ? { joints } : {}),
        ...(behind ? { behind } : {}),
      };
    } finally {
      roomRenderer.dispose();
    }
  }
  // The AI dialog circles the room from outside when the After has one; the input keeps its aspect.
  const aiAfter = st.project ? getActiveScene(st.project) : undefined;
  const aiRoomDims =
    st.project && aiAfter
      ? fluxRoom(aiAfter, st.project.shared.comparison?.before ?? st.project.shared.baseline)
      : undefined;
  const aiRoom =
    aiRoomDims && aiAfter
      ? {
          aspect: aiAfter.imageWidth / aiAfter.imageHeight,
          prepare: prepareAiPreview,
          // How many placed products the per-product export would repaint (one request each), and
          // whether any of them is a reconstruction's model (the dialog then opens on that method).
          refinable: refineTargets({ scene: aiAfter, materials }).slice(0, REFINE_MAX_PRODUCTS).length,
          refineByDefault: refineTargets({ scene: aiAfter, materials })
            .slice(0, REFINE_MAX_PRODUCTS)
            .some((target) => !target.fromPhoto),
          // Products drawn as their own photos: the dialog then opens on the empty-room method.
          photoProducts: photoProductCount({ scene: aiAfter, materials }),
        }
      : undefined;
  async function exportImage() {
    if (requireLogin('이미지 출력')) return;
    if (exporting || aiExporting) return;
    setExporting(true);
    setError('');
    const controller = new AbortController();
    exportAbort.current = controller;
    try {
      const blob = await captureExport(format, compare, undefined, undefined, {
        // The shown percent never steps back when the renderer revises its sample count.
        onProgress: (done, total) =>
          setExportProgress((previous) => nextExportProgress(previous, done, total)),
        signal: controller.signal,
        effects: photoEffects,
      });
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = `${st.project!.name}-${activeDesign?.name ?? '시안'}-${compare ? '비교' : 'After'}.${format === 'image/png' ? 'png' : 'jpg'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setExportModal(false);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (exportAbort.current === controller) exportAbort.current = null;
      setExporting(false);
      setExportProgress(null);
    }
  }
  async function saveWithThumbnail() {
    if (requireLogin('정식 저장')) return;
    if (savingPreview || !writable || !flushMaterialUsageInputs()) return;
    setSavingPreview(true);
    try {
      useEditor.getState().commit();
      await save();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingPreview(false);
    }
  }
  function viewComparison(mode: 'before' | 'after' | 'split') {
    if (!flushMaterialUsageInputs()) return;
    if (st.editing === 'before') {
      st.setEditing('after');
      setBeforeCatalog(false);
      setReviewOpen(false);
    }
    st.setMode(mode);
  }
  function prepareDesignAction() {
    if (!flushMaterialUsageInputs()) return false;
    useEditor.getState().commit();
    applyRequest.current++;
    setDetectionStatus('');
    setError('');
    return true;
  }
  function activateDesign(designId: string) {
    if (!prepareDesignAction()) return;
    useEditor.getState().selectDesign(designId);
    if (!writable) useEditor.setState({ saveStatus: 'saved' });
    setDesignsOpen(false);
    setComparisonOpen(false);
  }
  function toggleComparison(designId: string) {
    useEditor.getState().toggleDesignComparison(designId);
    if (!writable) useEditor.setState({ saveStatus: 'saved' });
    const message = useEditor.getState().error;
    if (message) throw new Error(message);
  }
  function openDesignComparison() {
    if (!prepareDesignAction()) return;
    if ((useEditor.getState().project?.comparisonDesignIds.length ?? 0) < 2) {
      setDesignsOpen(true);
      return;
    }
    setDesignsOpen(false);
    setComparisonOpen(true);
    setHasCompared(true);
  }
  function restoreRoom(redo: boolean) {
    if (
      !writable ||
      !window.confirm(
        redo
          ? '전체 복원 직전의 작업으로 다시 돌아갈까요? Before와 모든 시안·자재 수량·금액을 함께 바꿉니다.'
          : '크기 변경 직전으로 전체 복원할까요? 이후의 Before 수정, 시안 편집·생성·삭제, 자재 수량·금액 변경도 모두 되돌립니다. 전체 다시 실행으로 회수할 수 있어요.',
      )
    )
      return;
    if (!prepareDesignAction()) return;
    if (redo) useEditor.getState().redoRoomChange();
    else useEditor.getState().restoreRoomChange();
    setRoomOpen(false);
  }
  if (!loaded || !st.project || !scene)
    return (
      <main className="auth-page">
        <div className="stack" style={{ alignItems: 'center' }}>
          <Layers size={30} />
          <p>{error || '작업 공간을 불러오고 있어요…'}</p>
          {error && (
            <button className="btn" onClick={() => router.push('/')}>
              프로젝트 목록
            </button>
          )}
        </div>
      </main>
    );
  const catalogFacets = drawer.facets ?? emptyFacets();
  const activeFacets = effectiveFacets(facets, catalogFacets);
  const items = drawer.items;
  const drawerFiltered = !!search || hasFacets(activeFacets) || (tab === 'fixtures' && fixtureKind !== 'all');
  const hasSaveError = st.saveStatus === 'error' || (!!scope && !!lastSaveError.current);
  const status = isGuest
    ? '비로그인 체험 · 이 탭에 임시 보관'
    : st.saveStatus === 'saved'
      ? '클라우드에 저장됨'
      : st.saveStatus === 'saving'
        ? '저장 중…'
        : hasSaveError
          ? '저장 실패 · 다시 시도'
          : '변경사항 저장 대기';
  const inspector = (
    <details className="usage-properties" open>
      <summary>편집 속성</summary>
      <Inspector
        embedded
        materials={materials}
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        onRoomResize={() => setRoomOpen(true)}
        onMaterialsChanged={readVersions}
      />
    </details>
  );
  const chosenSurface = scene.surfaces.find((s) => s.id === st.selection && s.kind === tab);
  const applicableSurfaces = chosenSurface ? [chosenSurface] : scene.surfaces.filter((s) => s.kind === tab);
  return (
    <div
      className="editor-shell studio-editor"
      data-comparison={!!st.project.shared.comparison}
      onDragOver={(event) => {
        if (isGuest && event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!isGuest || !event.dataTransfer.files.length) return;
        event.preventDefault();
        setRoomViewerOpen(false);
        setRoomOpen(false);
        requireLogin('사진 업로드·공간 재구성');
      }}
      onPaste={(event) => {
        if (!isGuest || !event.clipboardData.files.length) return;
        event.preventDefault();
        setRoomViewerOpen(false);
        setRoomOpen(false);
        requireLogin('사진 업로드·공간 재구성');
      }}
    >
      {adminContext && (
        <div className="readonly-banner" role="status">
          <strong>
            관리자 편집 · {adminContext.owner.name} ({accountLabel(adminContext.owner.email)})
          </strong>
          <span>
            {' '}
            · 소유자 ID: {adminContext.owner.id} · 프로젝트 ID: {id}
          </span>
          <br />
          다른 회원의 프로젝트를 수정하고 있어요. 자동 저장되며 소유자는 바뀌지 않아요. 관리자 초안은
          메모리에만 보관되고 이 기기에 영구 복구본을 남기지 않아요.
        </div>
      )}
      <header className="editor-top">
        <button
          className="icon-btn"
          aria-label={studio ? '기본 배치 목록으로' : '프로젝트 목록으로'}
          onClick={() => {
            if (layoutStudio) layoutStudio.onBack();
            else void leave(adminContext ? '/admin/projects' : '/');
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <button
          className="editor-brand"
          style={{ background: 'none', borderTop: 0, borderLeft: 0, borderBottom: 0 }}
          onClick={() => {
            if (layoutStudio) layoutStudio.onBack();
            else void leave('/');
          }}
        >
          <span className="brand-mark">
            <Layers size={19} />
          </span>
          <span>공간미리</span>
        </button>
        {layoutStudio ? (
          layoutStudio.bar
        ) : (
          <div className="top-project">
            <input
              className="editor-title"
              aria-label="프로젝트명"
              value={st.project.name}
              disabled={!writable}
              onChange={(e) => st.renamed(e.target.value)}
            />
            <span className="save-state" data-testid="save-status">
              {status}
            </span>
            {scope && recoveryStatus && (
              <span className="save-state" data-testid="recovery-status">
                {recoveryStatus}
              </span>
            )}
            {hasSaveError && !error && !st.error && (
              <button className="text-button" onClick={() => void saveWithThumbnail()}>
                저장 다시 시도
              </button>
            )}
          </div>
        )}
        <div className="top-actions">
          <div className="editor-action-group editor-history" role="group" aria-label="실행 취소와 다시 실행">
            <div className="row undo-redo">
              <button
                className="icon-btn"
                title="실행 취소 (Ctrl+Z)"
                aria-label="실행 취소"
                aria-keyshortcuts="Control+Z Meta+Z"
                disabled={
                  !writable ||
                  !!st.draft ||
                  !!detectionStatus ||
                  !(st.editing === 'before'
                    ? st.project.shared.beforeHistory.past.length
                    : activeDesign?.history.past.length)
                }
                onClick={st.undo}
              >
                <Undo2 size={17} />
              </button>
              <button
                className="icon-btn"
                title="다시 실행 (Ctrl+Y)"
                aria-label="다시 실행"
                aria-keyshortcuts="Control+Y Meta+Y Control+Shift+Z Meta+Shift+Z"
                disabled={
                  !writable ||
                  !!st.draft ||
                  !!detectionStatus ||
                  !(st.editing === 'before'
                    ? st.project.shared.beforeHistory.future.length
                    : activeDesign?.history.future.length)
                }
                onClick={st.redo}
              >
                <Redo2 size={17} />
              </button>
            </div>
          </div>
          {studio ? (
            <button className="btn room-open-button" aria-label="공간 크기" onClick={() => setRoomOpen(true)}>
              <Ruler size={16} />
              <span>공간 크기</span>
            </button>
          ) : (
            <>
              <div
                className="editor-action-group editor-view-actions"
                role="group"
                aria-label="공간 비교 보기"
              >
                <div className="segmented">
                  <button
                    disabled={!!st.draft || !!detectionStatus}
                    className={st.mode === 'before' ? 'active' : ''}
                    aria-pressed={st.mode === 'before'}
                    onClick={() => viewComparison('before')}
                  >
                    Before
                  </button>
                  <button
                    disabled={!!st.draft || !!detectionStatus}
                    className={st.mode === 'after' && st.editing === 'after' ? 'active' : ''}
                    aria-pressed={st.mode === 'after' && st.editing === 'after'}
                    onClick={() => viewComparison('after')}
                  >
                    After
                  </button>
                </div>
                <button
                  className={`icon-btn ${st.mode === 'split' ? 'active' : ''}`}
                  disabled={!!st.draft || !!detectionStatus}
                  aria-pressed={st.mode === 'split'}
                  title="드래그 비교"
                  aria-label="드래그 비교"
                  onClick={() => viewComparison(st.mode === 'split' ? 'after' : 'split')}
                >
                  <Columns2 size={17} />
                </button>
              </div>
              <div
                className="editor-more"
                ref={moreRef}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setMoreOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && moreOpen) {
                    event.preventDefault();
                    event.stopPropagation();
                    setMoreOpen(false);
                    moreButton.current?.focus();
                  }
                }}
              >
                <button
                  ref={moreButton}
                  className="btn editor-more-toggle"
                  aria-expanded={moreOpen}
                  aria-controls={moreId}
                  onClick={() => setMoreOpen((value) => !value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    setMoreOpen(true);
                    requestAnimationFrame(() => {
                      moreRef.current
                        ?.querySelector<HTMLButtonElement>('.editor-secondary-actions button:not(:disabled)')
                        ?.focus();
                    });
                  }}
                >
                  <MoreHorizontal size={18} aria-hidden="true" />
                  더보기
                </button>
                <div
                  id={moreId}
                  className="editor-action-group editor-secondary-actions"
                  data-open={moreOpen}
                  role="group"
                  aria-label="공간 및 저장 작업"
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button:not(:disabled)') && moreOpen) {
                      moreButton.current?.focus();
                      setMoreOpen(false);
                    }
                  }}
                >
                  <button
                    className="btn room-open-button"
                    aria-label="공간 둘러보기"
                    title={isGuest ? '로그인 필요' : undefined}
                    disabled={!!detectionStatus || !activeDesign}
                    onClick={() => {
                      if (requireLogin('공간 둘러보기') || !prepareDesignAction()) return;
                      setRoomViewerOpen(true);
                    }}
                  >
                    <Layers size={16} />
                    공간 둘러보기
                    {isGuest && <LoginRequiredIcon />}
                  </button>
                  <button
                    className="btn ai-button"
                    title={isGuest ? '로그인 필요' : undefined}
                    onClick={() => {
                      if (!requireLogin('사진 AI 기능')) setAi(true);
                    }}
                  >
                    <Sparkles size={15} />
                    AI 고화질 보정<span className="badge">연결 필요</span>
                    {isGuest && <LoginRequiredIcon />}
                  </button>
                  <button
                    className="icon-btn"
                    title={isGuest ? '로그인 필요' : '지금 저장'}
                    style={isGuest ? { position: 'relative' } : undefined}
                    aria-label="지금 저장"
                    disabled={!writable || savingPreview}
                    onClick={() => void saveWithThumbnail()}
                  >
                    <Save size={17} />
                    {isGuest && <LoginRequiredIcon badge />}
                  </button>
                  {scene.room && (
                    <button
                      className="btn room-open-button"
                      aria-label="공간 크기"
                      title={isGuest ? '로그인 필요' : '공간 크기'}
                      disabled={!writable || !!st.draft || !!detectionStatus}
                      onClick={() => {
                        if (!requireLogin('공간 크기')) setRoomOpen(true);
                      }}
                    >
                      <Ruler size={16} />
                      <span>공간 크기</span>
                      {isGuest && <LoginRequiredIcon />}
                    </button>
                  )}
                  <button
                    className="btn primary"
                    aria-label="내보내기"
                    title={isGuest ? '로그인 필요' : undefined}
                    disabled={
                      comparisonOpen || !activeDesign || exporting || st.editing === 'before' || !!st.draft
                    }
                    onClick={() => {
                      if (!requireLogin('이미지 출력')) setExportModal(true);
                    }}
                  >
                    <Download size={15} />
                    <span className="export-label">내보내기</span>
                    {isGuest && <LoginRequiredIcon />}
                  </button>
                  <button className="icon-btn" title="사용 도움말" onClick={() => setHelp(true)}>
                    <HelpCircle size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </header>
      {!studio && (
        <div className="design-toolbar">
          <div className="row">
            <strong data-testid="active-design-name">{activeDesign?.name ?? '시안이 없어요'}</strong>
            <span className="muted">
              시안 {st.project.designs.length}/{MAX_DESIGNS}
            </span>
            <button
              className="btn small"
              onClick={() => {
                if (!prepareDesignAction()) return;
                setDesignsOpen(true);
              }}
            >
              시안 관리
            </button>
          </div>
          <div className="row">
            <span className="muted">
              비교 선택 {st.project.comparisonDesignIds.length}/{MAX_COMPARISON_DESIGNS}
            </span>
            <button className="btn small" onClick={openDesignComparison}>
              <Columns2 size={15} />
              {hasCompared && !comparisonOpen ? '시안 비교로 돌아가기' : '시안 비교'}
            </button>
            {!adminContext && st.project.shared.legacyHistory && (
              <button className="text-button" disabled={!!adminContext} onClick={() => setLegacyOpen(true)}>
                이전 편집 기록
              </button>
            )}
          </div>
        </div>
      )}
      {scope && recoveryArchives.length > 0 && (
        <details style={{ padding: '4px 16px' }}>
          <summary>보관된 복구본 {recoveryArchives.length}개</summary>
          {recoveryArchives.map((record, index) => (
            <div className="row" key={record.savedAt + index}>
              <span>
                {new Date(record.savedAt).toLocaleString()} · {record.document.name}
              </span>
              <button className="btn small" onClick={() => downloadRecovery(record)}>
                복구 데이터 다운로드
              </button>
              <button
                className="btn small"
                disabled={!writable}
                onClick={async () => {
                  if (!flushMaterialUsageInputs()) return;
                  useEditor.getState().commit();
                  if (!(await save())) return;
                  recoveryCopy.current = null;
                  setRecoveryPrompt({ record, kind: 'conflict' });
                }}
              >
                새 프로젝트로 복원
              </button>
            </div>
          ))}
        </details>
      )}
      {!isGuest && st.project.shared.comparison && (
        <div className={reconstructionStyles.bar}>
          <div>
            <strong>
              {st.editing === 'before'
                ? 'BEFORE · 기존 공간 재구성 중'
                : st.mode === 'before'
                  ? 'BEFORE · 사진에서 재구성한 기존 공간'
                  : st.mode === 'split'
                    ? 'BEFORE / AFTER · 같은 방, 같은 각도'
                    : 'AFTER · 새 공간 꾸미기'}
            </strong>
            <p>
              {st.editing === 'before'
                ? '사진과 초안을 비교하며 색감·기구 배치를 확인하세요.'
                : st.mode === 'before'
                  ? '기존 공간을 보고 있어요. 새 디자인을 계속 꾸미려면 상단 After를 누르세요.'
                  : '사진에서 만든 Before는 보관돼요. 새 타일과 제품은 After에 배치하고 자재 수량·금액에 반영해요.'}
            </p>
          </div>
          <div className={reconstructionStyles.barActions}>
            <button className="btn small" onClick={() => setReferenceOpen(true)}>
              참고 사진 보기
            </button>
            {st.editing === 'before' ? (
              <>
                <button
                  className="btn small"
                  onClick={() => {
                    setReviewOpen((v) => !v);
                    setBeforeCatalog(false);
                  }}
                >
                  초안 보정
                </button>
                <button
                  className="btn small"
                  onClick={() => {
                    setBeforeCatalog((v) => !v);
                    setCatalogOpen(true);
                    setReviewOpen(false);
                  }}
                >
                  등록 자재 보기
                </button>
                <button
                  className="btn primary small"
                  disabled={!writable || !!st.draft || !!detectionStatus}
                  onClick={() => {
                    viewComparison('after');
                  }}
                >
                  After 꾸미기로 돌아가기
                </button>
              </>
            ) : (
              <button
                className="btn small"
                disabled={!writable || !!st.draft || !!detectionStatus}
                onClick={() => {
                  st.setEditing('before');
                  setReviewOpen(true);
                  setBeforeCatalog(false);
                }}
              >
                기존 공간 수정
              </button>
            )}
          </div>
        </div>
      )}
      {!isGuest && roomViewerOpen && (
        <RoomViewer
          project={st.project}
          materials={materials}
          assetReader={assetReader}
          writable={writable}
          onView={st.setRoomView}
          saveStatus={st.saveStatus}
          saveError={st.error}
          onSave={() => void save()}
          onDesign={activateDesign}
          onClose={() => setRoomViewerOpen(false)}
        />
      )}
      {comparisonOpen ? (
        <DesignComparison
          projectId={st.project.id}
          roomContext={roomContext}
          lighting={photoLight}
          sharedRevision={st.project.shared.revision}
          designs={st.project.comparisonDesignIds
            .map((designId) => st.project!.designs.find((d) => d.id === designId)!)
            .filter(Boolean)}
          materials={materials}
          assetReader={assetReader}
          writable={writable}
          onEdit={activateDesign}
          onExclude={toggleComparison}
          onAddDesigns={() => setDesignsOpen(true)}
          onClose={() => setComparisonOpen(false)}
        />
      ) : !activeDesign ? (
        <main className="empty-design-state">
          <Layers size={32} />
          <h2>새 시안으로 시작하세요</h2>
          <p>기준 공간과 Before는 보관돼 있어요. 새 시안에서 타일과 제품을 배치할 수 있어요.</p>
          <button
            className="btn primary"
            disabled={!writable}
            onClick={() => {
              st.createDesign();
            }}
          >
            새 시안 만들기
          </button>
        </main>
      ) : (
        <div className="editor-body">
          <button
            className={`drawer-scrim ${catalogOpen || inspectorOpen ? 'visible' : ''}`}
            aria-label="패널 닫기"
            onClick={() => {
              setCatalogOpen(false);
              setInspectorOpen(false);
            }}
          />

          {!isGuest && st.editing === 'before' && st.project.shared.comparison && (
            <ReconstructionReviewPanel
              open={reviewOpen}
              onClose={() => setReviewOpen(false)}
              onMaterialsChanged={readVersions}
              onError={onError}
              onShowProperties={() => {
                setInspectorOpen(true);
                if (window.innerWidth <= 1100) setReviewOpen(false);
              }}
            />
          )}
          {(st.editing !== 'before' || beforeCatalog) && (
            <aside className={`catalog-panel ${catalogOpen ? 'open' : ''}`}>
              <div className="panel-title">
                자재 라이브러리
                <div className="row">
                  <button
                    className="icon-btn mobile-close"
                    aria-label="자재 패널 닫기"
                    onClick={() => setCatalogOpen(false)}
                  >
                    <X size={17} />
                  </button>
                  {canManageCatalog && (
                    <button
                      className="icon-btn"
                      title="자재 등록"
                      aria-label="신규 자재 등록"
                      disabled={!writable}
                      onClick={() => setForm(true)}
                    >
                      <Plus size={17} />
                    </button>
                  )}
                </div>
              </div>
              {!studio && (
                <div className="catalog-tabs">
                  <button
                    className={!layoutsOpen && tab === 'wall' ? 'active' : ''}
                    aria-pressed={!layoutsOpen && tab === 'wall'}
                    onClick={() => {
                      setLayoutsOpen(false);
                      setTab('wall');
                      st.select(null);
                      st.setTool('select');
                      applyRequest.current++;
                      setDetectionStatus('');
                    }}
                  >
                    벽 타일
                  </button>
                  <button
                    className={!layoutsOpen && tab === 'floor' ? 'active' : ''}
                    aria-pressed={!layoutsOpen && tab === 'floor'}
                    onClick={() => {
                      setLayoutsOpen(false);
                      setTab('floor');
                      st.select(null);
                      st.setTool('select');
                      applyRequest.current++;
                      setDetectionStatus('');
                    }}
                  >
                    바닥 타일
                  </button>
                  {!adminContext && (
                    <button
                      className={layoutsOpen ? 'active' : ''}
                      aria-pressed={layoutsOpen}
                      onClick={() => {
                        setLayoutsOpen(true);
                        st.select(null);
                        st.setTool('select');
                        applyRequest.current++;
                        setDetectionStatus('');
                      }}
                    >
                      기본 배치
                    </button>
                  )}
                  {canPlaceFixtures && (
                    <button
                      className={!layoutsOpen && tab === 'fixtures' ? 'active' : ''}
                      aria-pressed={!layoutsOpen && tab === 'fixtures'}
                      onClick={() => {
                        setLayoutsOpen(false);
                        setTab('fixtures');
                        applyRequest.current++;
                        setDetectionStatus('');
                      }}
                    >
                      위생도기
                    </button>
                  )}
                </div>
              )}
              {/* The kinds take the place of the old placing tip: two rows of cards stay in view. */}
              {!layoutsOpen && tab === 'fixtures' && (
                <FixtureKindChips
                  value={fixtureKind}
                  onChange={(kind) => {
                    setFixtureKind(kind);
                    applyRequest.current++;
                    setDetectionStatus('');
                  }}
                />
              )}
              {layoutsOpen && (
                <FixtureLayoutsPanel
                  state={layouts.state}
                  disabledReason={layoutDisabledReason}
                  busyId={placingLayout}
                  onPick={(layout, placements) => void applyLayout(layout, placements)}
                  onRetry={() => void layouts.reload()}
                />
              )}
              {/* One row in a wide panel (the drawer), two rows in the narrow desktop panel. */}
              <div className={`catalog-query ${layoutsOpen ? '!hidden' : ''}`}>
                {tab !== 'fixtures' && (
                  <label className="catalog-target">
                    적용 위치
                    <select
                      aria-label="타일 적용 위치"
                      value={
                        st.pendingRegion?.kind === tab
                          ? st.pendingRegion.id
                          : scene.surfaces.some((s) => s.id === st.selection && s.kind === tab)
                            ? st.selection!
                            : 'all'
                      }
                      onChange={(e) => {
                        st.select(e.target.value === 'all' ? null : e.target.value);
                        st.setTool('select');
                        applyRequest.current++;
                        setDetectionStatus('');
                      }}
                    >
                      <option value="all">전체 {tab === 'wall' ? '벽' : '바닥'}</option>
                      {scene.surfaces
                        .filter((s) => s.kind === tab)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      {st.pendingRegion?.kind === tab && (
                        <option value={st.pendingRegion.id}>{st.pendingRegion.name}</option>
                      )}
                    </select>
                  </label>
                )}
                {/* The order shares the search row: no row of its own, two rows of cards stay in view. */}
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <label className="search-box catalog-search min-w-0 flex-1">
                    <Search size={14} />
                    <input
                      aria-label="편집기 자재 검색"
                      placeholder="자재명, 브랜드 검색"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <SortSelect compact value={sort} onChange={setSort} />
                </div>
              </div>
              <MaterialFacets
                compact
                className={`catalog-facets ${layoutsOpen ? '!hidden' : ''}`}
                options={catalogFacets}
                value={facets}
                onChange={setFacets}
              />
              <div className={`catalog-grid ${layoutsOpen ? '!hidden' : ''}`} ref={drawerGrid}>
                {items.length === 0 && drawer.status === 'loading' && (
                  <div className="empty-catalog" role="status">
                    자재를 불러오는 중…
                  </div>
                )}
                {items.length === 0 && (drawer.status === 'done' || drawer.status === 'idle') && (
                  <div className="empty-catalog">
                    {drawerFiltered ? (
                      <>
                        조건에 맞는 자재가 없어요.
                        <br />
                        <button
                          className="text-button"
                          onClick={() => {
                            setSearch('');
                            setFacets(emptyFacets());
                            setFixtureKind('all');
                          }}
                        >
                          필터 초기화
                        </button>
                      </>
                    ) : isGuest ? (
                      '현재 체험할 수 있는 공용 자재가 없어요.'
                    ) : (
                      <>
                        등록된 자재가 없어요.
                        <br />내 상품 이미지를 등록해 주세요.
                      </>
                    )}
                  </div>
                )}
                {items.map((card) => (
                  <button
                    key={card.versionId}
                    data-page-item
                    className={`material-tile ${applicableSurfaces.length > 0 && applicableSurfaces.every((s) => s.materialVersionId === card.versionId) ? 'selected' : ''}`}
                    aria-pressed={
                      applicableSurfaces.length > 0 &&
                      applicableSurfaces.every((surface) => surface.materialVersionId === card.versionId)
                    }
                    aria-busy={picking === card.versionId}
                    disabled={!writable || !!picking}
                    onClick={() => void pickMaterial(card)}
                    title={`${card.name} 적용`}
                  >
                    <div className="swatch">
                      {applicableSurfaces.length > 0 &&
                        applicableSurfaces.every(
                          (surface) => surface.materialVersionId === card.versionId,
                        ) && (
                          <span className="material-selection-mark" aria-hidden="true">
                            <Check size={14} />
                          </span>
                        )}
                      <AssetImage
                        lazy
                        size="list"
                        assetId={card.imageAssetId}
                        alt={card.name}
                        className={card.category === 'tile' ? '' : 'product-image'}
                      />
                    </div>
                    <strong>{card.name}</strong>
                    <small>
                      {card.widthMm} × {card.heightMm} mm{card.versionScope === 'shared' ? ' · 공용' : ''}
                    </small>
                  </button>
                ))}
                <LoadMore
                  pages={drawer}
                  root={drawerGrid}
                  focusItem={(index) =>
                    drawerGrid.current?.querySelectorAll<HTMLElement>('[data-page-item]')[index]
                  }
                />
              </div>
              {!studio && (
                <div className="catalog-footer">
                  {canManageCatalog && (
                    <button className="btn" disabled={!writable} onClick={() => setForm(true)}>
                      <Plus size={14} />내 자재 등록하기
                    </button>
                  )}
                  <button
                    className="text-button"
                    style={{ fontSize: 11 }}
                    onClick={() => leave('/materials')}
                  >
                    자재 라이브러리
                    <ExternalLink size={12} />
                  </button>
                </div>
              )}
            </aside>
          )}
          {roomContext ? (
            <RoomCanvasWorkspace
              materials={materials}
              assetReader={assetReader}
              onError={onError}
              showCatalog={() => {
                if (st.editing === 'before') {
                  setReviewOpen((value) => !value);
                  setBeforeCatalog(false);
                } else setCatalogOpen((value) => !value);
                setInspectorOpen(false);
              }}
              showInspector={() => {
                setInspectorOpen((value) => !value);
                setCatalogOpen(false);
              }}
              onRegionCreated={() => {
                setCatalogOpen(true);
                setInspectorOpen(false);
              }}
            />
          ) : (
            <CanvasWorkspace
              materials={materials}
              onRenderer={onRenderer}
              onError={onError}
              showCatalog={() => {
                if (st.editing === 'before') {
                  setReviewOpen((v) => !v);
                  setBeforeCatalog(false);
                } else setCatalogOpen((v) => !v);
                setInspectorOpen(false);
              }}
              showInspector={() => {
                setInspectorOpen((v) => !v);
                setCatalogOpen(false);
              }}
              onRegionCreated={() => {
                setCatalogOpen(true);
                setInspectorOpen(false);
              }}
            />
          )}
          <div className={`usage-drawer ${inspectorOpen ? 'open' : ''}`}>
            <MaterialUsagePanel
              key={activeDesign.id}
              design={activeDesign}
              materials={materials}
              currentCatalog={latest}
              assetReader={assetReader}
              writable={writable && st.editing === 'after' && !st.draft && !detectionStatus}
              beforeViewing={st.mode !== 'after' || st.editing === 'before'}
              onChange={st.changeMaterialUsage}
              onClose={() => setInspectorOpen(false)}
            >
              {inspector}
            </MaterialUsagePanel>
          </div>
        </div>
      )}
      {designsOpen && (
        <DesignManager
          projectId={st.project.id}
          roomContext={roomContext}
          lighting={photoLight}
          sharedRevision={st.project.shared.revision}
          designs={st.project.designs}
          activeDesignId={st.project.activeDesignId}
          comparisonDesignIds={st.project.comparisonDesignIds}
          materials={materials}
          assetReader={assetReader}
          writable={writable}
          onCreate={(name) => {
            if (writable) {
              if (!prepareDesignAction()) return;
              st.createDesign(name);
            }
          }}
          onDuplicate={(designId) => {
            if (writable) {
              if (!prepareDesignAction()) return;
              st.copyDesign(designId);
            }
          }}
          onRename={(designId, name) => {
            if (writable) st.renameDesign(designId, name);
          }}
          onDelete={(designId) => {
            if (writable) {
              if (!prepareDesignAction()) return;
              st.deleteDesign(designId);
            }
          }}
          onActivate={activateDesign}
          onToggleComparison={toggleComparison}
          onCompare={openDesignComparison}
          onClose={() => setDesignsOpen(false)}
        />
      )}
      {!error && (detectionStatus || detectionNotice) && (
        <div
          className="detection-toast"
          role="status"
          aria-live="polite"
          data-testid={detectionStatus ? 'auto-detection-status' : 'auto-detection-notice'}
        >
          <div className="min-w-0">
            <span>{detectionStatus || detectionNotice}</span>
            {detectionStatus && detectionModel.visible && detectionModel.snapshot && (
              <div className="mt-1.5 w-[min(320px,70vw)]">
                <ModelLoadingProgress
                  compact
                  title="벽·바닥 분석 AI 모델"
                  snapshot={detectionModel.snapshot}
                  showMessage={false}
                />
              </div>
            )}
          </div>
          <button
            className="icon-btn"
            aria-label={detectionStatus ? '영역 찾기 취소' : '자동 적용 안내 닫기'}
            onClick={() => {
              applyRequest.current++;
              setDetectionStatus('');
              setDetectionNotice('');
              detectionModel.reset();
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {(error || st.error) && (
        <div role="alert" className="editor-error row between">
          <span>{error || st.error}</span>
          {hasSaveError && !recoveryPrompt && (
            <button className="btn small" disabled={savingPreview} onClick={() => void saveWithThumbnail()}>
              저장 다시 시도
            </button>
          )}
          <button
            className="icon-btn"
            aria-label="오류 닫기"
            onClick={() => {
              setError('');
              useEditor.setState({ error: '' });
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {form && canManageCatalog && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="신규 자재 등록">
          <div className="modal-card">
            <MaterialForm
              onCancel={() => setForm(false)}
              onSaved={(v) => {
                setMaterials((prev) => ({ ...prev, [v.id]: v }));
                refresh();
                setForm(false);
              }}
            />
          </div>
        </div>
      )}
      {adminContext && adminConflict && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="관리자 저장 충돌">
          <div className="modal-card" style={{ maxWidth: 760 }}>
            <h2>서버에서 프로젝트가 변경됐어요</h2>
            <p>
              현재 수정은 메모리에 보존했어요. 덮어쓰지 않고 서버 저장본과 비교할 수 있어요. 이 창을 닫거나
              새로고침하면 저장하지 않은 초안을 잃을 수 있어요.
            </p>
            <details>
              <summary>현재 수정 내용 · revision {st.project.storageRevision}</summary>
              <pre style={{ maxHeight: 220, overflow: 'auto' }}>{JSON.stringify(st.project, null, 2)}</pre>
            </details>
            {adminServer && (
              <details>
                <summary>서버 저장본 · revision {adminServer.storageRevision}</summary>
                <pre style={{ maxHeight: 220, overflow: 'auto' }}>{JSON.stringify(adminServer, null, 2)}</pre>
              </details>
            )}
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button
                className="btn"
                disabled={adminReloadBusy}
                onClick={async () => {
                  setAdminReloadBusy(true);
                  try {
                    setAdminServer(await repositories.projects.load(id));
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e));
                  } finally {
                    setAdminReloadBusy(false);
                  }
                }}
              >
                서버 저장본 확인
              </button>
              {adminServer && (
                <button
                  className="btn"
                  disabled={adminReloadBusy}
                  onClick={async () => {
                    if (!confirm('현재 메모리 초안을 버리고 확인한 서버 저장본으로 바꿀까요?')) return;
                    setAdminReloadBusy(true);
                    try {
                      const versions = await withSceneVersions(repositories, materials, adminServer);
                      setMaterials(versions);
                      st.load(adminServer);
                      scheduler.start();
                      cloudCommittedContent.current = projectContentKey(adminServer);
                      lastSaveError.current = '';
                      setError('');
                      setAdminConflict(false);
                      setAdminServer(null);
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setAdminReloadBusy(false);
                    }
                  }}
                >
                  서버본 사용 · 현재 초안 버리기
                </button>
              )}
              <button className="btn" onClick={() => setAdminConflict(false)}>
                현재 초안 유지
              </button>
            </div>
          </div>
        </div>
      )}
      {recoveryPrompt && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="클라우드 작업 복구">
          <div className="modal-card" style={{ maxWidth: 680 }}>
            <h2>
              {recoveryPrompt.kind === 'conflict'
                ? '서버 저장본과 다른 복구본이 있어요'
                : '이 기기에 저장한 작업이 있어요'}
            </h2>
            <p>
              {new Date(recoveryPrompt.record.savedAt).toLocaleString()} ·{' '}
              {recoveryPrompt.record.document.name}
            </p>
            <p>
              {recoveryPrompt.kind === 'conflict'
                ? '서버본과 복구본을 모두 보존해요. 복구본은 새 프로젝트로 만들 수 있고, 기존 서버본을 덮어쓰지 않아요.'
                : recoveryPrompt.kind === 'unavailable'
                  ? '서버 저장본을 확인하지 못했어요. 같은 계정의 기기 복구본으로 작업할 수 있어요. 연결 후 서버본과 다르면 별도 프로젝트로 복원합니다.'
                  : '마지막 클라우드 저장 이후의 변경이 있어요. 복구본을 이어서 편집하거나 서버 저장본을 사용할 수 있어요.'}
            </p>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {recoveryPrompt.kind !== 'conflict' && (
                <button
                  className="btn primary"
                  disabled={recoveryBusy || !writable}
                  onClick={() => void resolveRecovery('resume')}
                >
                  복구본 이어서 편집
                </button>
              )}
              <button
                className="btn"
                disabled={recoveryBusy || !writable}
                onClick={() => void resolveRecovery('copy')}
              >
                새 프로젝트로 복원
              </button>
              <button className="btn" disabled={recoveryBusy} onClick={() => void resolveRecovery('server')}>
                서버 저장본 사용 · 복구본 보관
              </button>
              <button className="btn" onClick={() => downloadRecovery(recoveryPrompt.record)}>
                복구 데이터 다운로드
              </button>
              <button className="btn" disabled={recoveryBusy} onClick={() => void leave('/')}>
                목록으로
              </button>
            </div>
            <p className="muted">
              복구 데이터에는 장면과 자산 참조가 포함돼요. 이미지·3D 파일 자체는 별도 클라우드 자산입니다.
            </p>
          </div>
        </div>
      )}
      {!adminContext && legacyOpen && st.project.shared.legacyHistory && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="이전 버전 편집 기록">
          <div className="modal-card">
            <div className="modal-header">
              <h2>이전 편집 기록</h2>
              <button className="btn" onClick={() => setLegacyOpen(false)}>
                닫기
              </button>
            </div>
            <p>이전 버전의 기록을 별도 프로젝트로 복원해요. 현재 시안은 유지돼요.</p>
            {[
              ...st.project.shared.legacyHistory.past.map((frame, i) => ({
                frame,
                label: `이전 기록 ${i + 1}`,
              })),
              ...st.project.shared.legacyHistory.future.map((frame, i) => ({
                frame,
                label: `다시 실행 기록 ${i + 1}`,
              })),
            ].map(({ frame, label }) => (
              <div className="row between" key={label} style={{ marginTop: 10 }}>
                <span>
                  {label} · 제품 {frame.fixtures.length}개
                </span>
                <button
                  className="btn small"
                  disabled={!writable}
                  onClick={async () => {
                    try {
                      if (!prepareDesignAction()) return;
                      const restored = createProjectFromLegacyFrame(useEditor.getState().project!, frame);
                      await repositories.projects.create(restored);
                      await leave('/projects/' + restored.id);
                    } catch (failure) {
                      setError(failure instanceof Error ? failure.message : String(failure));
                    }
                  }}
                >
                  별도 프로젝트로 복원
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {referenceOpen && st.project.shared.comparison && (
        <div
          className={reconstructionStyles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="기존 공간 참고 사진"
          onClick={() => setReferenceOpen(false)}
        >
          <div className={reconstructionStyles.referenceModal} onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3>기존 공간 참고 사진</h3>
              <button className="btn" autoFocus onClick={() => setReferenceOpen(false)}>
                닫기
              </button>
            </div>
            <AssetImage
              assetId={st.project.shared.comparison.referenceOriginalAssetId}
              alt="기존 공간 원본 사진"
            />
          </div>
        </div>
      )}
      {roomOpen && st.project.shared.baseline.room && (
        <RoomDialog
          mode="resize"
          initial={st.project.shared.baseline.room}
          affectedDesignCount={st.project.designs.length}
          onRestore={st.project.roomHistory?.past ? () => restoreRoom(false) : undefined}
          onRedoRestore={st.project.roomHistory?.future ? () => restoreRoom(true) : undefined}
          resetWarnings={(room) => [
            ...st.project!.designs.flatMap((design) =>
              roomResetWarnings(design.scene, room).map((w) => design.name + ': ' + w),
            ),
            ...(st.project!.shared.comparison
              ? roomResetWarnings(st.project!.shared.comparison.before, room).map((w) => 'Before: ' + w)
              : []),
          ]}
          onApply={resizeRoom}
          onClose={() => {
            roomRequest.current++;
            setRoomOpen(false);
          }}
        />
      )}
      {!isGuest && exportModal && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="이미지 내보내기">
          <div className="modal-card" style={{ maxWidth: 1000 }}>
            <div className="modal-header">
              <h2>결과 이미지 저장</h2>
              <button
                className="icon-btn"
                onClick={() => {
                  exportAbort.current?.abort();
                  setExportModal(false);
                  setAiExporting(false);
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div className="field-grid">
              <label className="field">
                이미지 구성
                <select
                  className="input"
                  value={compare ? 'compare' : 'after'}
                  onChange={(e) => setCompare(e.target.value === 'compare')}
                >
                  <option value="after">현재 After</option>
                  <option value="compare">Before / After 좌우 비교</option>
                </select>
              </label>
              <label className="field">
                파일 형식
                <select
                  className="input"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                >
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPG</option>
                </select>
              </label>
            </div>
            {roomContext && (
              <label className="mt-3 flex items-start gap-2 text-[13px] font-medium">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={photoEffects}
                  disabled={exporting}
                  onChange={(e) => setPhotoEffects(e.target.checked)}
                />
                <span>
                  사진 효과{' '}
                  <span className="font-normal text-[color:var(--muted)]">
                    · 약한 빛 번짐·가장자리 어두움·입자감. 견적용 원본은 끄고 받으세요. AI 변환에는 넣지
                    않아요.
                  </span>
                </span>
              </label>
            )}
            <div className="export-preview">
              <Check size={17} style={{ display: 'inline', marginRight: 8 }} />
              자재·배치·색감 반영 · 편집 도구 제외
              <br />
              <small>원본 크기 이내, 전체 긴 변 최대 4096px</small>
            </div>
            <p className="muted" style={{ fontSize: 12 }}>
              가상 시공 이미지이며 실제 색상, 치수, 설치 가능 여부는 실측 및 현장 확인이 필요합니다.
            </p>
            {exporting && exportProgress && (
              <div className="mb-3">
                <ProgressMeter
                  compact
                  title="고화질로 만드는 중"
                  label="고화질 이미지 만들기"
                  percent={exportProgress.percent}
                  valueText={`고화질 이미지 ${Math.floor(exportProgress.done)}/${exportProgress.total}장, ${Math.floor(exportProgress.percent)}%`}
                  message="여러 장을 겹쳐 부드러운 그림자와 윤곽을 만들어요."
                  detail={`${Math.floor(exportProgress.done)}/${exportProgress.total}장`}
                  testId="editor-export-progress"
                  percentTestId="editor-export-percent"
                  action={
                    <button type="button" className="btn" onClick={() => exportAbort.current?.abort()}>
                      다운로드 취소
                    </button>
                  }
                />
              </div>
            )}
            <AiExport
              key={`${scopeKey}-${activeDesign?.id}`}
              capture={captureAiInput}
              room={aiRoom}
              filename={`${st.project?.name ?? '공간'}-${activeDesign?.name ?? '시안'}`}
              userId={userId}
              disabled={exporting}
              onBusyChange={setAiExporting}
            />
            <div className="modal-footer">
              <button
                className="btn"
                onClick={() => {
                  exportAbort.current?.abort();
                  setExportModal(false);
                  setAiExporting(false);
                }}
              >
                닫기
              </button>
              <button
                className="btn primary"
                disabled={exporting || aiExporting}
                onClick={() => void exportImage()}
              >
                <Download size={15} />
                {exporting ? '이미지 만드는 중…' : '이미지 다운로드'}
              </button>
            </div>
          </div>
        </div>
      )}
      {(help || (!isGuest && ai)) && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <h2>{ai ? 'AI 고화질 보정 · 연결 필요' : '공간미리 사용 안내'}</h2>
              <button
                className="icon-btn"
                onClick={() => {
                  setHelp(false);
                  setAi(false);
                }}
              >
                <X size={18} />
              </button>
            </div>
            {ai ? (
              <p className="muted">
                벽·바닥 찾기는 브라우저 안에서 자동으로 처리합니다. AI 고화질 보정·자동 배경 제거와 3D 배치는
                아직 연결되지 않았습니다. 이 버튼은 사진을 전송하거나 비용을 발생시키지 않습니다.
              </p>
            ) : (
              <ol className="help-list">
                <li>‘벽 타일’이나 ‘바닥 타일’을 선택한 뒤 원하는 자재를 누르면 해당 영역에 바로 적용돼요.</li>
                <li>
                  {isGuest
                    ? '적용 위치에서 전체 또는 개별 벽·바닥을 선택할 수 있어요.'
                    : '처음에는 사진에서 영역을 자동으로 찾아요. 적용 위치에서 전체 또는 개별 면을 선택할 수 있어요.'}
                </li>
                <li>기본 벽과 바닥은 삭제되지 않아요. 타일은 변경하거나 적용을 해제할 수 있어요.</li>
                <li>제품은 화면에서 선택해 이동·크기 조절·삭제하고, 잠금으로 고정할 수 있어요.</li>
                <li>공간 크기에서 가로·깊이·높이를 바꾸면 타일과 제품 크기가 함께 맞춰져요.</li>
                <li>
                  {isGuest
                    ? 'Ctrl+Z 실행 취소, Ctrl+Y 다시 실행, Delete 선택 자재 삭제와 시안 비교·속성 조절을 사용할 수 있어요. 상단 공간 둘러보기·공간 크기·AI·정식 저장·내보내기는 로그인 후 사용할 수 있어요.'
                    : 'Before / After 비교 후 이미지를 내려받으세요. Ctrl+S 저장, Ctrl+Z 실행 취소, Ctrl+Y 다시 실행, Delete 선택 자재 삭제를 지원해요. 상단의 화살표 버튼으로도 되돌리거나 다시 실행할 수 있어요.'}
                </li>
              </ol>
            )}
            <p className="notice" style={{ fontSize: 12, marginTop: 20 }}>
              {isGuest
                ? '체험 내용은 이 탭에만 임시 보관돼요. 계속 보관하려면 로그인하고 저장하세요.'
                : '프로젝트는 로그인 계정의 서버 저장소에 보관돼요. 저장 상태를 확인해 주세요. 이미지 내보내기는 편집 가능한 프로젝트 백업이 아니에요.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Trial only (open issue 13-a, docs/layout-width-20261205.md): the candidate measures for the
 * before/after pictures, set by e2e/layout-width-pictures.spec.ts in the browser's storage. Nothing
 * sets it in the app; without it 기본 배치 measures with the registered width as before.
 */
function trialLayoutMeasure(): { measure?: 'shown' | 'between' } {
  try {
    const value = window.localStorage.getItem('sjn:trial-layout-measure');
    return value === 'shown' || value === 'between' ? { measure: value } : {};
  } catch {
    return {};
  }
}
