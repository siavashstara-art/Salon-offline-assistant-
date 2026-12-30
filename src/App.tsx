import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Paintbrush, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import {
  BackdropId,
  BackgroundMode,
  BeautyParams,
  BeautyProfile,
  DEFAULT_BODY_PINS,
  DEFAULT_FACE_PINS,
  DEFAULT_PARAMS,
  StoredBeautyProfile,
  WarpPins,
  normalizeParams,
} from "./lib/beautyProfile";
import { loadImageElement, renderBeautyToCanvas } from "./lib/beautyEngine";
import {
  BACKDROP_OPTIONS,
  NumericParamKey,
  PARAM_DEFINITIONS,
  PARAM_GROUPS,
  SAMPLE_PORTRAITS,
  STARTER_PRESETS,
  countActiveParams,
  toPersianDigits,
} from "./lib/presets";
import { StudioCanvas, ViewMode } from "./components/StudioCanvas";
import { SliderControl } from "./components/SliderControl";
import { SaveProfileModal } from "./components/SaveProfileModal";
import { ProfilesLibrary } from "./components/ProfilesLibrary";
import { CompareView } from "./components/CompareView";
import { PosterStudio } from "./components/PosterStudio";
import { BridalStudio } from "./components/BridalStudio";
import { HairMakeupStudio } from "./components/HairMakeupStudio";
import { AuthModal } from "./components/AuthModal";
import { AvatarStudio } from "./components/AvatarStudio";
import { SalonManager } from "./components/SalonManager";
import { WalletModal, WalletTx } from "./components/WalletModal";
import {
  ACCESSORY_META,
  AccessoryId,
  LENS_COLORS,
  OverlayState,
  createDefaultOverlayState,
  normalizeOverlayState,
} from "./lib/accessoriesEngine";
import { BUSINESS_MODES, BusinessModeId } from "./lib/businessModes";
import { Locale, useI18n } from "./lib/i18n";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  auth,
  deleteCloudProfile,
  fetchServerCredits,
  listCloudProfiles,
  saveCloudProfile,
  ServerCredits,
  testFirestoreConnection,
} from "./lib/firebase";

type AppTab = "studio" | "avatar" | "hair" | "bridal" | "poster" | "library" | "compare" | "salon";
type InspectorTab = "retouch" | "clinic" | "background" | "accessories";

const SEED_FLAG_KEY = "tavana_seeded_v1";
const WALLET_KEY = "tavana_wallet_v1";
const BIZ_MODE_KEY = "tavana_biz_mode_v1";
const BRAND_NAME_KEY = "tavana_brand_name_v1";

export default function App() {
  const { locale, setLocale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<AppTab>("studio");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("retouch");
  const [viewMode, setViewMode] = useState<ViewMode>("split");

  const [params, setParams] = useState<BeautyParams>(STARTER_PRESETS[0].params);
  const [activeProfileName, setActiveProfileName] = useState<string | null>(
    STARTER_PRESETS[0].name
  );
  const [profiles, setProfiles] = useState<StoredBeautyProfile[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeSampleId, setActiveSampleId] = useState<string | null>(
    SAMPLE_PORTRAITS[0].id
  );
  const [isBodyFraming, setIsBodyFraming] = useState(false);
  const [pins, setPins] = useState<WarpPins>(DEFAULT_FACE_PINS);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);

  // Backdrops cache
  const [backdropImages, setBackdropImages] = useState<Record<string, HTMLImageElement>>({});
  const [customBackdropImg, setCustomBackdropImg] = useState<HTMLImageElement | null>(null);
  const customBackdropUrlRef = useRef<string | null>(null);
  const customBackdropInputRef = useRef<HTMLInputElement | null>(null);

  // Manual freehand privacy blur/pixelate mask
  const [manualMaskCanvas, setManualMaskCanvas] = useState<HTMLCanvasElement | null>(null);
  const [manualMaskVersion, setManualMaskVersion] = useState(0);
  const [manualMaskMode, setManualMaskMode] = useState<"blur" | "pixelate">("pixelate");

  // Live Canvas Overlays: masks, tiara, jewelry, eye lenses, piercings, tattoos & face privacy
  const [overlay, setOverlay] = useState<OverlayState>(() => createDefaultOverlayState());
  const [selectedAccessoryId, setSelectedAccessoryId] = useState<AccessoryId>("crown");

  // Visitor business personalization preset & custom brand title
  const [businessMode, setBusinessMode] = useState<BusinessModeId>(() => {
    try {
      const saved = window.localStorage.getItem(BIZ_MODE_KEY);
      if (saved === "salon" || saved === "bridal" || saved === "clinic" || saved === "boutique") {
        return saved;
      }
    } catch {
      // ignore
    }
    return "salon";
  });
  const [customBrandName, setCustomBrandName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(BRAND_NAME_KEY) || "";
    } catch {
      return "";
    }
  });

  // Server-authoritative AI credit balance (never stored/faked locally)
  const [serverCredits, setServerCredits] = useState<number | null>(null);
  const [dailyCreditsUsed, setDailyCreditsUsed] = useState<number>(0);
  const [dailyCreditsCap, setDailyCreditsCap] = useState<number>(30);
  const [creditsLoading, setCreditsLoading] = useState<boolean>(false);
  const [creditsError, setCreditsError] = useState<string | null>(null);
  const [walletTx, setWalletTx] = useState<WalletTx[]>(() => {
    try {
      const raw = window.localStorage.getItem(WALLET_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { tx?: WalletTx[] };
        if (Array.isArray(parsed.tx)) return parsed.tx.slice(0, 20);
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAiSource, setIsAiSource] = useState(false);

  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadObjectUrlRef = useRef<string | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  // Persist wallet activity notes only (credit balance always comes from server)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        WALLET_KEY,
        JSON.stringify({ tx: walletTx.slice(0, 20) })
      );
    } catch {
      // ignore
    }
  }, [walletTx]);

  // Persist business preset & custom brand name
  useEffect(() => {
    try {
      window.localStorage.setItem(BIZ_MODE_KEY, businessMode);
      window.localStorage.setItem(BRAND_NAME_KEY, customBrandName);
    } catch {
      // ignore
    }
  }, [businessMode, customBrandName]);

  const refreshServerCredits = useCallback(async () => {
    if (!auth.currentUser) {
      setServerCredits(null);
      setDailyCreditsUsed(0);
      setCreditsError(null);
      return;
    }
    setCreditsLoading(true);
    setCreditsError(null);
    try {
      const state = await fetchServerCredits();
      setServerCredits(state.balance);
      setDailyCreditsUsed(state.dailyUsed);
      setDailyCreditsCap(state.dailyCap);
    } catch (err) {
      setServerCredits(null);
      setCreditsError(
        err instanceof Error ? err.message : "دریافت موجودی از سرور انجام نشد."
      );
    } finally {
      setCreditsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (authUser) {
      void refreshServerCredits();
    } else {
      setServerCredits(null);
      setDailyCreditsUsed(0);
      setCreditsError(null);
    }
  }, [authReady, authUser, refreshServerCredits]);

  const handleCreditUsed = useCallback(
    (label: string, credits?: ServerCredits) => {
      if (credits && typeof credits.balance === "number") {
        setServerCredits(credits.balance);
        setDailyCreditsUsed(credits.dailyUsed);
        setDailyCreditsCap(credits.dailyCap);
        setCreditsError(null);
      } else {
        void refreshServerCredits();
      }
      setWalletTx((prev) => [
        { id: `${Date.now()}`, label, delta: -1, at: Date.now() },
        ...prev.slice(0, 19),
      ]);
    },
    [refreshServerCredits]
  );

  const handleRequestPlan = useCallback(
    (planName: string, priceLabel: string) => {
      setWalletTx((prev) => [
        {
          id: `${Date.now()}`,
          label: `درخواست ${planName} (${priceLabel})`,
          delta: 0,
          at: Date.now(),
        },
        ...prev.slice(0, 19),
      ]);
      showNotice("درخواست ثبت شد. برای پرداخت آنلاین نیاز به اتصال درگاه بانکی است.");
    },
    [showNotice]
  );

  const handleApplyBusinessMode = useCallback(
    (modeId: BusinessModeId) => {
      const preset = BUSINESS_MODES.find((b) => b.id === modeId);
      if (!preset) return;
      setBusinessMode(modeId);
      if (preset.defaultSampleId && activeSampleId !== preset.defaultSampleId) {
        const sample = SAMPLE_PORTRAITS.find((s) => s.id === preset.defaultSampleId);
        if (sample) {
          setIsBodyFraming(sample.framing === "body");
          setPins(sample.framing === "body" ? DEFAULT_BODY_PINS : DEFAULT_FACE_PINS);
          setActiveSampleId(sample.id);
          void loadImageElement(sample.src).then((img) => {
            setSourceImage(img);
            const c = document.createElement("canvas");
            const scale = Math.min(1, 700 / Math.max(img.width, img.height));
            c.width = Math.max(1, Math.round(img.width * scale));
            c.height = Math.max(1, Math.round(img.height * scale));
            setManualMaskCanvas(c);
            setManualMaskVersion((v) => v + 1);
          });
        }
      }
      if (preset.id === "clinic") {
        setInspectorTab("clinic");
        setActiveTab("studio");
      } else if (preset.id === "salon") {
        setInspectorTab("accessories");
        setActiveTab("studio");
      } else if (preset.id === "bridal") {
        setActiveTab("bridal");
      } else if (preset.id === "boutique") {
        setActiveTab("poster");
      }
      showNotice(`قالب آماده «${preset.label[locale]}» فعال شد.`);
    },
    [activeSampleId, locale, showNotice]
  );

  // Preload built-in backdrop images
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded: Record<string, HTMLImageElement> = {};
      for (const opt of BACKDROP_OPTIONS) {
        if (!opt.src) continue;
        try {
          loaded[opt.id] = await loadImageElement(opt.src);
        } catch {
          // Graceful fallback to solid color
        }
      }
      if (!cancelled) setBackdropImages(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Create fresh manual mask canvas when source image loads
  const resetMaskForImage = useCallback((img: HTMLImageElement) => {
    const c = document.createElement("canvas");
    const scale = Math.min(1, 700 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    setManualMaskCanvas(c);
    setManualMaskVersion((v) => v + 1);
  }, []);

  const handleClearManualMask = useCallback(() => {
    if (!manualMaskCanvas) return;
    const ctx = manualMaskCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, manualMaskCanvas.width, manualMaskCanvas.height);
      setManualMaskVersion((v) => v + 1);
    }
  }, [manualMaskCanvas]);

  const activeBackdropImage = useMemo(() => {
    if (params.bgBackdropId === "custom") return customBackdropImg;
    return backdropImages[params.bgBackdropId] || null;
  }, [params.bgBackdropId, backdropImages, customBackdropImg]);

  const activeBackdropColor = useMemo(() => {
    const opt = BACKDROP_OPTIONS.find((b) => b.id === params.bgBackdropId);
    return opt?.color || "#EFECE7";
  }, [params.bgBackdropId]);

  // Startup Firestore check & Auth readiness gate
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load saved profiles from IndexedDB
  const refreshProfiles = useCallback(async () => {
    try {
      const existing = await BeautyProfile.list();
      setProfiles(existing);
      setStorageError(null);
      return existing;
    } catch {
      setStorageError("دسترسی به حافظه محلی مرورگر (IndexedDB) ممکن نشد.");
      return [];
    }
  }, []);

  // Sync cloud profiles once authenticated
  useEffect(() => {
    if (!authReady || !authUser) return;
    let cancelled = false;
    (async () => {
      try {
        const cloudList = await listCloudProfiles(authUser.uid);
        if (cancelled) return;
        if (cloudList.length > 0) {
          await BeautyProfile.importMany(cloudList);
          await refreshProfiles();
        }
      } catch {
        // Keep local IndexedDB working even if cloud read fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, refreshProfiles]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await BeautyProfile.list();
        const alreadySeeded = window.localStorage.getItem(SEED_FLAG_KEY) === "1";
        if (list.length === 0 && !alreadySeeded) {
          for (const preset of STARTER_PRESETS) {
            await BeautyProfile.save(preset.name, preset.params);
          }
          window.localStorage.setItem(SEED_FLAG_KEY, "1");
          const seeded = await BeautyProfile.list();
          if (!cancelled) setProfiles(seeded);
        } else if (!cancelled) {
          setProfiles(list);
          if (list.length > 0 && !alreadySeeded) {
            window.localStorage.setItem(SEED_FLAG_KEY, "1");
          }
        }
      } catch {
        if (!cancelled) {
          setStorageError("دسترسی به حافظه محلی مرورگر (IndexedDB) ممکن نشد.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load sample portrait image
  const loadSample = useCallback(
    async (sampleId: string) => {
      const sample = SAMPLE_PORTRAITS.find((s) => s.id === sampleId);
      if (!sample) return;
      setSourceError(null);
      setActiveSampleId(sampleId);
      const bodyMode = sample.framing === "body";
      setIsBodyFraming(bodyMode);
      setPins(bodyMode ? DEFAULT_BODY_PINS : DEFAULT_FACE_PINS);
      setParams((prev) => ({ ...prev, warpPins: undefined }));
      try {
        const img = await loadImageElement(sample.src);
        setSourceImage(img);
        resetMaskForImage(img);
      } catch {
        setSourceError("بارگذاری تصویر نمونه ناموفق بود.");
      }
    },
    [resetMaskForImage]
  );

  useEffect(() => {
    void loadSample(SAMPLE_PORTRAITS[0].id);
    return () => {
      if (uploadObjectUrlRef.current) URL.revokeObjectURL(uploadObjectUrlRef.current);
      if (customBackdropUrlRef.current) URL.revokeObjectURL(customBackdropUrlRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, [loadSample]);

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsWebcamActive(false);
  }, []);

  const handleToggleWebcam = useCallback(async () => {
    setWebcamError(null);
    if (isWebcamActive) {
      stopWebcam();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError("این مرورگر از دسترسی به دوربین پشتیبانی نمی‌کند.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsBodyFraming(false);
      setPins(DEFAULT_FACE_PINS);
      setIsWebcamActive(true);
    } catch {
      setWebcamError("دسترسی به دوربین تأیید نشد. می‌توانید عکس خود را آپلود کنید.");
    }
  }, [isWebcamActive, stopWebcam]);

  const handleSelectSample = useCallback(
    (sampleId: string) => {
      if (isWebcamActive) stopWebcam();
      setIsAiSource(false);
      void loadSample(sampleId);
    },
    [isWebcamActive, stopWebcam, loadSample]
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (isWebcamActive) stopWebcam();
      if (!file.type.startsWith("image/")) {
        setSourceError("لطفاً یک فایل تصویری معتبر انتخاب کنید.");
        return;
      }
      if (uploadObjectUrlRef.current) URL.revokeObjectURL(uploadObjectUrlRef.current);
      const url = URL.createObjectURL(file);
      uploadObjectUrlRef.current = url;
      setSourceError(null);
      setActiveSampleId(null);
      setIsAiSource(false);
      try {
        const img = await loadImageElement(url);
        setSourceImage(img);
        resetMaskForImage(img);
        showNotice("تصویر جدید بارگذاری شد.");
      } catch {
        setSourceError("خواندن تصویر انتخاب‌شده ممکن نشد.");
      }
    },
    [isWebcamActive, stopWebcam, resetMaskForImage, showNotice]
  );

  const handleSendDataUrlToStudio = useCallback(
    async (dataUrl: string, label: string) => {
      if (isWebcamActive) stopWebcam();
      try {
        const img = await loadImageElement(dataUrl);
        setSourceImage(img);
        setActiveSampleId(null);
        setParams(DEFAULT_PARAMS);
        setActiveProfileName(null);
        setIsBodyFraming(true);
        setPins(DEFAULT_BODY_PINS);
        setIsAiSource(true);
        resetMaskForImage(img);
        setViewMode("split");
        setActiveTab("studio");
        showNotice(`«${label}» برای ویرایش نهایی به استودیو ارسال شد.`);
      } catch {
        showNotice("انتقال تصویر به استودیو ناموفق بود.");
      }
    },
    [isWebcamActive, stopWebcam, resetMaskForImage, showNotice]
  );

  const handleSendDataUrlToPoster = useCallback(
    async (dataUrl: string, label: string) => {
      if (isWebcamActive) stopWebcam();
      try {
        const img = await loadImageElement(dataUrl);
        setSourceImage(img);
        setActiveSampleId(null);
        setParams(DEFAULT_PARAMS);
        setIsBodyFraming(true);
        setPins(DEFAULT_BODY_PINS);
        setIsAiSource(true);
        resetMaskForImage(img);
        setActiveTab("poster");
        showNotice(`«${label}» آماده طراحی پوستر استوری و اشتراک‌گذاری است.`);
      } catch {
        showNotice("انتقال تصویر به پوستر ناموفق بود.");
      }
    },
    [isWebcamActive, stopWebcam, resetMaskForImage, showNotice]
  );

  const handleUploadBackdrop = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) return;
      if (customBackdropUrlRef.current) {
        URL.revokeObjectURL(customBackdropUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      customBackdropUrlRef.current = url;
      try {
        const img = await loadImageElement(url);
        setCustomBackdropImg(img);
        setParams((prev) => ({
          ...prev,
          bgMode: "replace",
          bgBackdropId: "custom",
          bgStrength: prev.bgStrength < 60 ? 92 : prev.bgStrength,
        }));
        showNotice("پس‌زمینه دلخواه بارگذاری شد.");
      } catch {
        showNotice("بارگذاری پس‌زمینه ناموفق بود.");
      }
    },
    [showNotice]
  );

  const handleNumericParamChange = useCallback(
    (key: NumericParamKey, value: number) => {
      setParams((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const handleUpdatePins = useCallback((nextPins: WarpPins) => {
    setPins(nextPins);
    setParams((prev) => ({ ...prev, warpPins: nextPins }));
  }, []);

  const handleResetPins = useCallback(() => {
    const base = isBodyFraming ? DEFAULT_BODY_PINS : DEFAULT_FACE_PINS;
    setPins(base);
    setParams((prev) => ({ ...prev, warpPins: undefined }));
  }, [isBodyFraming]);

  const handleResetAll = useCallback(() => {
    setParams(DEFAULT_PARAMS);
    setOverlay(createDefaultOverlayState());
    setActiveProfileName(null);
    handleClearManualMask();
  }, [handleClearManualMask]);

  const handleSaveProfile = useCallback(
    async (name: string) => {
      await BeautyProfile.save(name, params, overlay);
      if (authUser) {
        try {
          await saveCloudProfile(authUser.uid, name, params);
        } catch {
          // Local copy already saved safely
        }
      }
      await refreshProfiles();
      setActiveProfileName(name);
      showNotice(`پروفایل «${name}» (همراه با ماسک و اکسسوری‌ها) ذخیره شد.`);
    },
    [params, overlay, authUser, refreshProfiles, showNotice]
  );

  const handleLoadProfile = useCallback(
    async (profile: StoredBeautyProfile) => {
      const fresh = await BeautyProfile.load(profile.name);
      const target = fresh || profile;
      const norm = normalizeParams(target.params);
      setParams(norm);
      if (norm.warpPins) {
        setPins(norm.warpPins);
      }
      if (target.overlay) {
        setOverlay(normalizeOverlayState(target.overlay));
      }
      setActiveProfileName(target.name);
      setActiveTab("studio");
      showNotice(`پروفایل «${target.name}» اعمال شد.`);
    },
    [showNotice]
  );

  const handleOverwriteProfile = useCallback(
    async (name: string) => {
      await BeautyProfile.save(name, params, overlay);
      if (authUser) {
        try {
          await saveCloudProfile(authUser.uid, name, params);
        } catch {
          // Local copy already saved
        }
      }
      await refreshProfiles();
      setActiveProfileName(name);
      showNotice(`پروفایل «${name}» با تنظیمات فعلی به‌روزرسانی شد.`);
    },
    [params, overlay, authUser, refreshProfiles, showNotice]
  );

  const handleDeleteProfile = useCallback(
    async (name: string) => {
      await BeautyProfile.remove(name);
      if (authUser) {
        try {
          await deleteCloudProfile(authUser.uid, name);
        } catch {
          // Ignore cloud delete error if offline
        }
      }
      await refreshProfiles();
      if (activeProfileName === name) setActiveProfileName(null);
      showNotice(`پروفایل «${name}» حذف شد.`);
    },
    [activeProfileName, authUser, refreshProfiles, showNotice]
  );

  const handleExportAll = useCallback(() => {
    const blob = new Blob([JSON.stringify(profiles, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tavana-beauty-profiles.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showNotice("فایل پشتیبان پروفایل‌ها دریافت شد.");
  }, [profiles, showNotice]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        const count = await BeautyProfile.importMany(list);
        await refreshProfiles();
        showNotice(`${toPersianDigits(count)} پروفایل وارد حافظه شد.`);
      } catch {
        setStorageError("ساختار فایل JSON معتبر نیست.");
      }
    },
    [refreshProfiles, showNotice]
  );

  const handleExportPng = useCallback(() => {
    const exportSource = isWebcamActive ? videoRef.current : sourceImage;
    if (!exportSource) return;
    const canvas = document.createElement("canvas");
    renderBeautyToCanvas(exportSource, canvas, params, {
      maxDimension: 1400,
      isBodyFraming,
      pins: params.warpPins || pins,
      backdropImage: activeBackdropImage,
      backdropColor: activeBackdropColor,
      manualMaskCanvas,
      manualMaskMode,
      overlay,
    });
    const link = document.createElement("a");
    const safeName = (activeProfileName || "tavana-portrait").replace(/\s+/g, "-");
    link.download = `${safeName}.png`;
    link.href = canvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    link.remove();
    showNotice("تصویر نهایی با فرمت PNG ذخیره شد.");
  }, [
    isWebcamActive,
    sourceImage,
    params,
    isBodyFraming,
    pins,
    activeBackdropImage,
    activeBackdropColor,
    manualMaskCanvas,
    manualMaskMode,
    overlay,
    activeProfileName,
    showNotice,
  ]);

  const activeCount = countActiveParams(params);

  return (
    <div className="tavana-luxe min-h-screen flex flex-col bg-[#0B0A09] text-[#F5EFE6]">
      {/* Strict 3-Zone Luxury Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#382B20] bg-[#100D0B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-6 sm:gap-8 px-4 sm:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="text-xl font-bold tracking-tight text-[#EAD9B7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {customBrandName.trim() || t.brand}
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-3.5 sm:gap-5 text-xs sm:text-sm font-medium overflow-x-auto"
          >
            {(
              [
                { id: "studio", label: t.nav.studio },
                { id: "avatar", label: t.nav.avatar },
                { id: "hair", label: t.nav.hair },
                { id: "bridal", label: t.nav.bridal },
                { id: "poster", label: t.nav.poster },
                { id: "salon", label: t.nav.salon },
                { id: "library", label: t.nav.library },
              ] as const
            ).map((item) => {
              const active =
                activeTab === item.id ||
                (item.id === "library" && activeTab === "compare");
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "text-[#EAD9B7]"
                      : "text-[#C9BBA6] hover:text-[#F5EFE6]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D4AF37]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Gold CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsSaveModalOpen(true)}
              className="rounded-lg bg-[#D4AF37] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B0A09] hover:bg-[#E5C55C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.saveProfile}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 sm:px-8 py-6 sm:py-8">
        {storageError && (
          <div className="mb-6 rounded-lg border border-[#B83254]/25 bg-[#B83254]/5 px-4 py-3 text-sm text-[#9E2746]">
            {storageError}
          </div>
        )}

        {/* On-site Visitor Business Template Personalization Bar */}
        {(activeTab === "studio" ||
          activeTab === "avatar" ||
          activeTab === "hair" ||
          activeTab === "bridal" ||
          activeTab === "poster") && (
          <div className="mb-5 flex flex-col gap-2.5 rounded-xl border border-[#382B20] bg-[#16120F] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {BUSINESS_MODES.map((mode) => {
                  const active = businessMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => handleApplyBusinessMode(mode.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? "bg-[#D4AF37] text-[#0B0A09]"
                          : "border border-[#382B20] bg-[#1D1611] text-[#C9BBA6] hover:border-[#544030] hover:text-[#F5EFE6]"
                      }`}
                    >
                      {mode.label[locale]}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={customBrandName}
                onChange={(e) => setCustomBrandName(e.target.value)}
                placeholder={
                  BUSINESS_MODES.find((b) => b.id === businessMode)?.brandDefault[
                    locale
                  ] || "نام سالن، کلینیک یا مزون شما..."
                }
                aria-label="Custom brand name"
                className="w-full sm:w-56 rounded-lg border border-[#382B20] bg-[#0F0C0A] px-3 py-1.5 text-xs text-[#F5EFE6] placeholder:text-[#7E705D] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <p className="text-[11px] text-[#9C8E79]">
              {BUSINESS_MODES.find((b) => b.id === businessMode)?.tagline[locale]}
            </p>
          </div>
        )}

        {activeTab === "studio" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Primary Viewport Stage */}
              <div className="lg:col-span-8">
                <StudioCanvas
                  sourceImage={sourceImage}
                  sourceError={sourceError}
                  activeSampleId={activeSampleId}
                  isBodyFraming={isBodyFraming}
                  params={params}
                  pins={pins}
                  backdropImage={activeBackdropImage}
                  backdropColor={activeBackdropColor}
                  manualMaskCanvas={manualMaskCanvas}
                  manualMaskVersion={manualMaskVersion}
                  manualMaskMode={manualMaskMode}
                  overlay={overlay}
                  onUpdateOverlay={setOverlay}
                  onManualMaskModeChange={setManualMaskMode}
                  onManualMaskUpdated={() => setManualMaskVersion((v) => v + 1)}
                  onClearManualMask={handleClearManualMask}
                  onUpdatePins={handleUpdatePins}
                  onResetPins={handleResetPins}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                  onSelectSample={handleSelectSample}
                  onUploadFile={handleUploadFile}
                  onExportPng={handleExportPng}
                  activeProfileName={activeProfileName}
                  isWebcamActive={isWebcamActive}
                  onToggleWebcam={() => void handleToggleWebcam()}
                  webcamError={webcamError}
                  videoRef={videoRef}
                />
              </div>

            {/* Right Precision Inspector */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-xl border border-[#E4E4E7] bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
                <div>
                  <h1 className="text-base font-semibold text-[#111113]">
                    {t.editorTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#52525B] tabular-nums">
                    {t.activeSettings(
                      locale === "en"
                        ? String(activeCount)
                        : toPersianDigits(activeCount)
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetAll}
                  disabled={activeCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111113] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.reset}</span>
                </button>
              </div>

              {/* Inspector Category Tabs */}
              <div className="mt-4 grid grid-cols-4 gap-1 rounded-lg bg-[#EAEAEF] p-1">
                {(
                  [
                    { id: "retouch", label: t.inspector.retouch },
                    { id: "clinic", label: t.inspector.clinic },
                    { id: "background", label: t.inspector.background },
                    { id: "accessories", label: t.inspector.accessories },
                  ] as const
                ).map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setInspectorTab(tabItem.id)}
                    className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      inspectorTab === tabItem.id
                        ? "bg-white text-[#111113] shadow-sm"
                        : "text-[#52525B] hover:text-[#111113]"
                    }`}
                  >
                    {tabItem.label}
                  </button>
                ))}
              </div>

              {/* One-Tap Privacy Pack */}
              <div className="mt-3">
                {(() => {
                  const privacyActive =
                    overlay.privacy.facePixelate || overlay.privacy.faceBlur;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        if (privacyActive) {
                          setOverlay((prev) => ({
                            ...prev,
                            privacy: { ...prev.privacy, facePixelate: false, faceBlur: false },
                          }));
                          showNotice("بسته حریم خصوصی غیرفعال شد.");
                        } else {
                          setOverlay((prev) => ({
                            ...prev,
                            privacy: { ...prev.privacy, facePixelate: true, faceBlur: false },
                          }));
                          setParams((prev) => ({
                            ...prev,
                            bgMode: prev.bgMode === "none" ? "blur" : prev.bgMode,
                            bgStrength: prev.bgMode === "none" ? 75 : prev.bgStrength,
                          }));
                          showNotice("حریم خصوصی یک‌ضربه فعال شد (پیکسل چهره + محو پس‌زمینه).");
                        }
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        privacyActive
                          ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                          : "border-[#382B20] bg-[#1D1611] text-[#EAD9B7] hover:border-[#D4AF37]"
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {privacyActive
                          ? "حریم خصوصی یک‌ضربه فعال است (لغو)"
                          : "حریم خصوصی یک‌ضربه (پیکسل صورت + بوکه)"}
                      </span>
                    </button>
                  );
                })()}
              </div>

              {/* Saved Profiles Quick Strip */}
              {profiles.length > 0 && inspectorTab === "retouch" && (
                <div className="border-b border-[#E4E4E7] py-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#52525B]">
                      پروفایل‌های من
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("library")}
                      className="text-[#B83254] hover:underline cursor-pointer"
                    >
                      همه ({toPersianDigits(profiles.length)})
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {profiles.slice(0, 5).map((profile) => {
                      const active = activeProfileName === profile.name;
                      return (
                        <button
                          key={profile.name}
                          type="button"
                          onClick={() => void handleLoadProfile(profile)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? "border-[#111113] bg-[#111113] text-white"
                              : "border-[#E4E4E7] bg-[#FAFAFB] text-[#111113] hover:border-[#A1A1AA]"
                          }`}
                        >
                          {profile.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Retouch Tab Sliders */}
              {inspectorTab === "retouch" && (
                <div className="mt-2 divide-y divide-[#E4E4E7]">
                  {PARAM_GROUPS.filter((g) => g.section === "retouch").map(
                    (group) => {
                      const items = PARAM_DEFINITIONS.filter(
                        (p) => p.group === group.id
                      );
                      return (
                        <div key={group.id} className="py-3.5 first:pt-2 last:pb-0">
                          <h2 className="mb-1 text-xs font-semibold text-[#52525B]">
                            {group.label}
                          </h2>
                          <div className="divide-y divide-[#F4F4F5]">
                            {items.map((item) => (
                              <SliderControl
                                key={item.key}
                                label={item.label}
                                value={params[item.key]}
                                min={item.min}
                                max={item.max}
                                onChange={(val) =>
                                  handleNumericParamChange(item.key, val)
                                }
                                onReset={() =>
                                  handleNumericParamChange(item.key, 0)
                                }
                              />
                            ))}
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              )}

              {/* Clinic & Body Contouring Tab */}
              {inspectorTab === "clinic" && (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFB] p-3">
                    <div className="text-xs text-[#52525B]">
                      برای دقت بیشتر در کلینیک، نقاط را روی چهره یا اندام تراز کنید.
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setViewMode(viewMode === "pins" ? "split" : "pins")
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        viewMode === "pins"
                          ? "bg-[#D4AF37] text-[#0B0B0F]"
                          : "bg-[#111113] text-white hover:bg-[#27272A]"
                      }`}
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      <span>
                        {viewMode === "pins" ? "بازگشت به مقایسه" : "تنظیم نقاط"}
                      </span>
                    </button>
                  </div>

                  {/* Quick framing switch for uploaded photos */}
                  <div className="flex items-center justify-between text-xs border-b border-[#E4E4E7] pb-3">
                    <span className="text-[#52525B]">کادربندی عکس فعلی:</span>
                    <div className="inline-flex rounded-md bg-[#EAEAEF] p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsBodyFraming(false);
                          setPins(DEFAULT_FACE_PINS);
                          setParams((prev) => ({ ...prev, warpPins: undefined }));
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          !isBodyFraming
                            ? "bg-white text-[#111113] shadow-sm"
                            : "text-[#52525B]"
                        }`}
                      >
                        پرتره چهره
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsBodyFraming(true);
                          setPins(DEFAULT_BODY_PINS);
                          setParams((prev) => ({ ...prev, warpPins: undefined }));
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          isBodyFraming
                            ? "bg-white text-[#111113] shadow-sm"
                            : "text-[#52525B]"
                        }`}
                      >
                        تمام‌قد / اندام
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#E4E4E7]">
                    {PARAM_GROUPS.filter((g) => g.section === "clinic").map(
                      (group) => {
                        const items = PARAM_DEFINITIONS.filter(
                          (p) => p.group === group.id
                        );
                        return (
                          <div key={group.id} className="py-3 first:pt-1 last:pb-0">
                            <h2 className="mb-1 text-xs font-semibold text-[#52525B]">
                              {group.label}
                            </h2>
                            <div className="divide-y divide-[#F4F4F5]">
                              {items.map((item) => (
                                <SliderControl
                                  key={item.key}
                                  label={item.label}
                                  value={params[item.key]}
                                  min={item.min}
                                  max={item.max}
                                  onChange={(val) =>
                                    handleNumericParamChange(item.key, val)
                                  }
                                  onReset={() =>
                                    handleNumericParamChange(item.key, 0)
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>

                  <p className="border-t border-[#E4E4E7] pt-3 text-[11px] leading-relaxed text-[#71717A]">
                    پیش‌نمایش دو‌بعدی محلی برای مشاوره کلینیک و مدلینگ — تصاویر روی دستگاه باقی می‌مانند و به هیچ سروری ارسال نمی‌شوند.
                  </p>
                </div>
              )}

              {/* Background & Privacy Tab */}
              {inspectorTab === "background" && (
                <div className="mt-4 space-y-5">
                  <div>
                    <span className="block text-xs font-medium text-[#52525B] mb-2">
                      حالت پس‌زمینه
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "none", label: "اصلی" },
                          { id: "blur", label: "محو و تار" },
                          { id: "pixelate", label: "پیکسلی (مات)" },
                          { id: "replace", label: "تغییر پس‌زمینه" },
                        ] as Array<{ id: BackgroundMode; label: string }>
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() =>
                            setParams((prev) => ({
                              ...prev,
                              bgMode: mode.id,
                              bgStrength:
                                mode.id === "replace" && prev.bgStrength < 60
                                  ? 92
                                  : prev.bgStrength || 45,
                            }))
                          }
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            params.bgMode === mode.id
                              ? "border-[#111113] bg-[#111113] text-white"
                              : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {params.bgMode !== "none" && (
                    <div className="space-y-1 border-t border-[#E4E4E7] pt-3">
                      <SliderControl
                        label={
                          params.bgMode === "pixelate"
                            ? "اندازه پیکسل‌ها"
                            : params.bgMode === "blur"
                            ? "شدت محو کردن"
                            : "شفافیت جایگزینی"
                        }
                        value={params.bgStrength}
                        min={0}
                        max={100}
                        onChange={(val) =>
                          setParams((prev) => ({ ...prev, bgStrength: val }))
                        }
                        onReset={() =>
                          setParams((prev) => ({ ...prev, bgStrength: 45 }))
                        }
                      />
                      <SliderControl
                        label="حساسیت تفکیک سوژه"
                        value={params.bgSensitivity}
                        min={5}
                        max={95}
                        onChange={(val) =>
                          setParams((prev) => ({ ...prev, bgSensitivity: val }))
                        }
                        onReset={() =>
                          setParams((prev) => ({ ...prev, bgSensitivity: 45 }))
                        }
                      />
                    </div>
                  )}

                  {params.bgMode === "replace" && (
                    <div className="border-t border-[#E4E4E7] pt-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#52525B]">
                          انتخاب پس‌زمینه آماده
                        </span>
                        <input
                          ref={customBackdropInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadBackdrop(f);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => customBackdropInputRef.current?.click()}
                          className="inline-flex items-center gap-1 text-[#B83254] hover:underline cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          <span>آپلود پس‌زمینه</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {BACKDROP_OPTIONS.map((opt) => {
                          const active = params.bgBackdropId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setParams((prev) => ({
                                  ...prev,
                                  bgBackdropId: opt.id as BackdropId,
                                }))
                              }
                              className={`flex flex-col overflow-hidden rounded-lg border text-[11px] transition-colors cursor-pointer ${
                                active
                                  ? "border-[#B83254] text-[#111113] font-medium"
                                  : "border-[#E4E4E7] text-[#52525B] hover:border-[#A1A1AA]"
                              }`}
                            >
                              {opt.src ? (
                                <img
                                  src={opt.src}
                                  alt={opt.label}
                                  referrerPolicy="no-referrer"
                                  className="h-14 w-full object-cover"
                                />
                              ) : (
                                <div
                                  className="h-14 w-full"
                                  style={{ backgroundColor: opt.color }}
                                />
                              )}
                              <span className="truncate px-1.5 py-1.5">
                                {opt.label}
                              </span>
                            </button>
                          );
                        })}
                        {customBackdropImg && (
                          <button
                            type="button"
                            onClick={() =>
                              setParams((prev) => ({
                                ...prev,
                                bgBackdropId: "custom",
                              }))
                            }
                            className={`flex flex-col overflow-hidden rounded-lg border text-[11px] cursor-pointer ${
                              params.bgBackdropId === "custom"
                                ? "border-[#B83254] font-medium text-[#111113]"
                                : "border-[#E4E4E7] text-[#52525B]"
                            }`}
                          >
                            <div className="flex h-14 w-full items-center justify-center bg-[#F4F4F5] text-[10px]">
                              تصویر شما
                            </div>
                            <span className="truncate px-1.5 py-1.5">
                              دلخواه
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4">
                    <span className="text-xs text-[#52525B]">
                      محو یا پیکسل دستی روی بخش دلخواه
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setViewMode(viewMode === "brush" ? "split" : "brush")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111113] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                      <span>قلم محو</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Accessories, Masks, Jewelry, Eye Lenses, Piercings, Tattoos & Face Privacy */}
              {inspectorTab === "accessories" && (
                <div className="mt-4 space-y-5">
                  {/* Live Face Privacy Mask */}
                  <div className="space-y-2.5 border-b border-[#E4E4E7] pb-4">
                    <span className="block text-xs font-semibold text-[#52525B]">
                      حریم خصوصی زنده صورت
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOverlay((prev) => ({
                            ...prev,
                            privacy: {
                              ...prev.privacy,
                              facePixelate: !prev.privacy.facePixelate,
                              faceBlur: !prev.privacy.facePixelate
                                ? false
                                : prev.privacy.faceBlur,
                            },
                          }))
                        }
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          overlay.privacy.facePixelate
                            ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                            : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                        }`}
                      >
                        پیکسل کردن صورت
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOverlay((prev) => ({
                            ...prev,
                            privacy: {
                              ...prev.privacy,
                              faceBlur: !prev.privacy.faceBlur,
                              facePixelate: !prev.privacy.faceBlur
                                ? false
                                : prev.privacy.facePixelate,
                            },
                          }))
                        }
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          overlay.privacy.faceBlur
                            ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                            : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                        }`}
                      >
                        محو و تار صورت
                      </button>
                    </div>
                    {(overlay.privacy.facePixelate || overlay.privacy.faceBlur) && (
                      <div className="pt-1 space-y-1">
                        <SliderControl
                          label="شعاع پوشش صورت"
                          value={Math.round(overlay.privacy.faceRadius * 100)}
                          min={8}
                          max={35}
                          onChange={(val) =>
                            setOverlay((prev) => ({
                              ...prev,
                              privacy: { ...prev.privacy, faceRadius: val / 100 },
                            }))
                          }
                          onReset={() =>
                            setOverlay((prev) => ({
                              ...prev,
                              privacy: { ...prev.privacy, faceRadius: 0.18 },
                            }))
                          }
                        />
                        {overlay.privacy.facePixelate && (
                          <SliderControl
                            label="درشتی پیکسل"
                            value={overlay.privacy.blockSize}
                            min={6}
                            max={36}
                            onChange={(val) =>
                              setOverlay((prev) => ({
                                ...prev,
                                privacy: { ...prev.privacy, blockSize: val },
                              }))
                            }
                            onReset={() =>
                              setOverlay((prev) => ({
                                ...prev,
                                privacy: { ...prev.privacy, blockSize: 16 },
                              }))
                            }
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Eye Contact Lenses */}
                  <div className="space-y-2.5 border-b border-[#E4E4E7] pb-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#52525B]">لنز رنگی چشم</span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewMode(viewMode === "pins" ? "split" : "pins")
                        }
                        className="text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        {viewMode === "pins" ? "بازگشت به مقایسه" : "تنظیم مکان روی عکس"}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {LENS_COLORS.map((lensOpt) => {
                        const active = overlay.lens.colorId === lensOpt.id;
                        return (
                          <button
                            key={lensOpt.id}
                            type="button"
                            onClick={() =>
                              setOverlay((prev) => ({
                                ...prev,
                                lens: { ...prev.lens, colorId: lensOpt.id },
                              }))
                            }
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                              active
                                ? "border-[#D4AF37] bg-[#D4AF37]/15 text-[#111113]"
                                : "border-[#E4E4E7] bg-white text-[#52525B]"
                            }`}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-full border"
                              style={{
                                backgroundColor:
                                  lensOpt.hex === "transparent" ? "#241C16" : lensOpt.hex,
                                borderColor: lensOpt.ring,
                              }}
                            />
                            <span className="truncate">
                              {locale === "en"
                                ? lensOpt.labelEn
                                : locale === "ar"
                                ? lensOpt.labelAr
                                : lensOpt.labelFa}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {overlay.lens.colorId !== "none" && (
                      <div className="space-y-1 pt-1">
                        <SliderControl
                          label="شفافیت لنز"
                          value={Math.round(overlay.lens.opacity * 100)}
                          min={20}
                          max={90}
                          onChange={(val) =>
                            setOverlay((prev) => ({
                              ...prev,
                              lens: { ...prev.lens, opacity: val / 100 },
                            }))
                          }
                          onReset={() =>
                            setOverlay((prev) => ({
                              ...prev,
                              lens: { ...prev.lens, opacity: 0.58 },
                            }))
                          }
                        />
                        <SliderControl
                          label="فاصله دو چشم"
                          value={Math.round(overlay.lens.spread * 1000)}
                          min={40}
                          max={160}
                          onChange={(val) =>
                            setOverlay((prev) => ({
                              ...prev,
                              lens: { ...prev.lens, spread: val / 1000 },
                            }))
                          }
                          onReset={() =>
                            setOverlay((prev) => ({
                              ...prev,
                              lens: { ...prev.lens, spread: 0.088 },
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>

                  {/* Masks, Tiara, Jewelry, Piercings & Tattoos */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#52525B]">
                        ماسک، تاج، جواهرات، پیرسینگ و تاتو
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewMode(viewMode === "pins" ? "split" : "pins")
                        }
                        className="text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        جابه‌جایی دستی
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ACCESSORY_META.map((meta) => {
                        const item = overlay.accessories[meta.id];
                        return (
                          <button
                            key={meta.id}
                            type="button"
                            onClick={() => {
                              setSelectedAccessoryId(meta.id);
                              setOverlay((prev) => ({
                                ...prev,
                                accessories: {
                                  ...prev.accessories,
                                  [meta.id]: {
                                    ...prev.accessories[meta.id],
                                    enabled: !prev.accessories[meta.id].enabled,
                                  },
                                },
                              }));
                            }}
                            className={`rounded-lg border px-2.5 py-2 text-right text-[11px] font-medium transition-colors cursor-pointer ${
                              item.enabled
                                ? "border-[#D4AF37] bg-[#D4AF37] text-[#0B0A09]"
                                : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111113]"
                            }`}
                          >
                            {locale === "en"
                              ? meta.labelEn
                              : locale === "ar"
                              ? meta.labelAr
                              : meta.labelFa}
                          </button>
                        );
                      })}
                    </div>

                    {overlay.accessories[selectedAccessoryId]?.enabled && (
                      <div className="border-t border-[#E4E4E7] pt-3 space-y-1">
                        <span className="block text-[11px] text-[#52525B]">
                          تنظیم اندازه و شفافیت «
                          {ACCESSORY_META.find((m) => m.id === selectedAccessoryId)?.labelFa}
                          »
                        </span>
                        <SliderControl
                          label="اندازه"
                          value={Math.round(
                            overlay.accessories[selectedAccessoryId].scale * 100
                          )}
                          min={40}
                          max={200}
                          onChange={(val) =>
                            setOverlay((prev) => ({
                              ...prev,
                              accessories: {
                                ...prev.accessories,
                                [selectedAccessoryId]: {
                                  ...prev.accessories[selectedAccessoryId],
                                  scale: val / 100,
                                },
                              },
                            }))
                          }
                          onReset={() =>
                            setOverlay((prev) => ({
                              ...prev,
                              accessories: {
                                ...prev.accessories,
                                [selectedAccessoryId]: {
                                  ...prev.accessories[selectedAccessoryId],
                                  scale: 1,
                                },
                              },
                            }))
                          }
                        />
                        <SliderControl
                          label="شفافیت"
                          value={Math.round(
                            overlay.accessories[selectedAccessoryId].opacity * 100
                          )}
                          min={20}
                          max={100}
                          onChange={(val) =>
                            setOverlay((prev) => ({
                              ...prev,
                              accessories: {
                                ...prev.accessories,
                                [selectedAccessoryId]: {
                                  ...prev.accessories[selectedAccessoryId],
                                  opacity: val / 100,
                                },
                              },
                            }))
                          }
                          onReset={() =>
                            setOverlay((prev) => ({
                              ...prev,
                              accessories: {
                                ...prev.accessories,
                                [selectedAccessoryId]: {
                                  ...prev.accessories[selectedAccessoryId],
                                  opacity: 0.95,
                                },
                              },
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === "avatar" && (
          <AvatarStudio
            isSignedIn={Boolean(authUser)}
            onRequireAuth={() => setIsAuthModalOpen(true)}
            onSendToStudio={(dataUrl, label) =>
              void handleSendDataUrlToStudio(dataUrl, label)
            }
            onSendToPoster={(dataUrl, label) =>
              void handleSendDataUrlToPoster(dataUrl, label)
            }
            onNotify={showNotice}
            onCreditUsed={handleCreditUsed}
          />
        )}

        {activeTab === "hair" && (
          <HairMakeupStudio
            sourceImage={sourceImage}
            isSignedIn={Boolean(authUser)}
            onRequireAuth={() => setIsAuthModalOpen(true)}
            onUploadFile={handleUploadFile}
            onSelectSample={handleSelectSample}
            onSendToStudio={(dataUrl, label) =>
              void handleSendDataUrlToStudio(dataUrl, label)
            }
            onNotify={showNotice}
            onCreditUsed={handleCreditUsed}
          />
        )}

        {activeTab === "bridal" && (
          <BridalStudio
            isSignedIn={Boolean(authUser)}
            onRequireAuth={() => setIsAuthModalOpen(true)}
            onSendToStudio={(dataUrl, label) =>
              void handleSendDataUrlToStudio(dataUrl, label)
            }
            onNotify={showNotice}
            onCreditUsed={handleCreditUsed}
          />
        )}

        {activeTab === "poster" && (
          <PosterStudio
            sourceImage={sourceImage}
            activeSampleId={activeSampleId}
            isBodyFraming={isBodyFraming}
            params={params}
            pins={pins}
            backdropImage={activeBackdropImage}
            backdropColor={activeBackdropColor}
            manualMaskCanvas={manualMaskCanvas}
            manualMaskVersion={manualMaskVersion}
            manualMaskMode={manualMaskMode}
            overlay={overlay}
            customBrandName={customBrandName.trim() || undefined}
            isAiSource={isAiSource}
            onSelectSample={handleSelectSample}
            onUploadFile={handleUploadFile}
            onNotify={showNotice}
          />
        )}

        {activeTab === "library" && (
          <ProfilesLibrary
            profiles={profiles}
            activeProfileName={activeProfileName}
            sourceImage={sourceImage}
            currentParams={params}
            onLoad={(p) => void handleLoadProfile(p)}
            onOverwrite={handleOverwriteProfile}
            onDelete={handleDeleteProfile}
            onImport={handleImportJson}
            onExportAll={handleExportAll}
            onOpenSaveModal={() => setIsSaveModalOpen(true)}
            onOpenCompare={() => setActiveTab("compare")}
          />
        )}

        {activeTab === "salon" && (
          <SalonManager
            brandName={customBrandName.trim() || undefined}
            onNotify={showNotice}
          />
        )}

        {activeTab === "compare" && (
          <CompareView
            profiles={profiles}
            currentParams={params}
            sourceImage={sourceImage}
            onApply={(newParams, name) => {
              const norm = normalizeParams(newParams);
              setParams(norm);
              if (norm.warpPins) setPins(norm.warpPins);
              setActiveProfileName(name);
              setActiveTab("studio");
              showNotice(
                name
                  ? `پروفایل «${name}» در استودیو اعمال شد.`
                  : "تنظیمات در استودیو اعمال شد."
              );
            }}
          />
        )}
      </main>

      {/* Quiet Luxury Footer + Trilingual Switcher */}
      <footer className="border-t border-[#382B20] bg-[#100D0B]">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 sm:px-8 py-4 text-xs text-[#C9BBA6]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#EAD9B7] font-medium">{t.footerBrand}</span>
            <span aria-hidden="true" className="text-[#544030]">·</span>
            <span>{t.footerLocalNote}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsWalletModalOpen(true);
                if (authUser) void refreshServerCredits();
              }}
              className="rounded-lg border border-[#D4AF37]/45 bg-[#1D1611] px-3 py-1.5 text-[11px] font-medium text-[#EAD9B7] hover:border-[#D4AF37] transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.walletBtn(
                serverCredits === null
                  ? "—"
                  : locale === "en"
                  ? String(serverCredits)
                  : toPersianDigits(serverCredits)
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="rounded-lg border border-[#382B20] bg-[#16120F] px-3 py-1.5 text-[11px] font-medium text-[#EAD9B7] hover:border-[#D4AF37] transition-colors whitespace-nowrap cursor-pointer"
            >
              {authUser
                ? authUser.displayName || authUser.phoneNumber || authUser.email
                : t.accountBtn}
            </button>

            <div
              className="inline-flex items-center gap-1 rounded-lg border border-[#382B20] bg-[#16120F] p-1"
              role="group"
              aria-label="Language"
            >
              {(
                [
                  { id: "fa", label: "فارسی" },
                  { id: "ar", label: "العربية" },
                  { id: "en", label: "English" },
                ] as Array<{ id: Locale; label: string }>
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setLocale(lang.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    locale === lang.id
                      ? "bg-[#D4AF37] text-[#0B0A09]"
                      : "text-[#C9BBA6] hover:text-[#F5EFE6]"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* Save Profile Modal */}
      <SaveProfileModal
        isOpen={isSaveModalOpen}
        initialName={activeProfileName || ""}
        existingNames={profiles.map((p) => p.name)}
        params={params}
        onClose={() => setIsSaveModalOpen(false)}
        onSave={handleSaveProfile}
      />

      {/* Google (Gmail) & Iran Phone (+98) Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        user={authUser}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={showNotice}
      />

      {/* Wallet & Pricing Modal */}
      <WalletModal
        isOpen={isWalletModalOpen}
        credits={serverCredits}
        dailyUsed={dailyCreditsUsed}
        dailyCap={dailyCreditsCap}
        loading={creditsLoading}
        error={creditsError}
        isSignedIn={Boolean(authUser)}
        onRefreshCredits={() => void refreshServerCredits()}
        onRequireAuth={() => setIsAuthModalOpen(true)}
        transactions={walletTx}
        onClose={() => setIsWalletModalOpen(false)}
        onRequestPlan={handleRequestPlan}
      />

      {/* Transient Confirmation Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-6 z-50 rounded-lg border border-[#D4AF37]/45 bg-[#1C1611] px-4 py-2.5 text-xs font-medium text-[#EAD9B7] shadow-2xl"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
