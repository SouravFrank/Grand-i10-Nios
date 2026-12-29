import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Asset } from 'expo-asset';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { AppAlert, AppAlertProvider } from '@/components/AppAlert';
import { AppTextField } from '@/components/AppTextField';
import { LiquidOrbsBackground } from '@/components/LiquidOrbsBackground';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { TyreHealthSection } from '@/components/TyreHealthSection';
import { pushDocumentToRealtimeDb } from '@/services/realtime/documentsRepository';
import { getLocalDocument, saveDocumentFromUri } from '@/services/storage/localDocuments';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import type {
  CarDocumentKey,
  CarSpec,
  CarSpecEditableFieldKey,
  CarSpecFieldUpdateSubmission,
} from '@/types/models';
import { dayjs, INDIA_DATE_FORMAT, normalizeIndianDate } from '@/utils/day';

import fastagLogo from '../../assets/images/fastag-seeklogo.webp';
import insurancePdf from '../../assets/pdf/insurence.pdf';
import numberPlateJpg from '../../assets/pdf/number_plate.jpg';
import pdiReportPdf from '../../assets/pdf/pdi_report.pdf';
import rcPdf from '../../assets/pdf/RC.pdf';
import tyre_warranty from '../../assets/pdf/tyre_yoko.pdf';

type CarInfoBottomSheetProps = {
  visible: boolean;
  carSpec: CarSpec;
  lastOdometer: number;
  onClose: () => void;
  onSaveFieldEdit: (submission: CarSpecFieldUpdateSubmission) => void;
};

type SpecRow = {
  key: string;
  label: string;
  value: string;
  editable: boolean;
  canCopy?: boolean;
};

type CarSpecTab = 'health' | 'on_road' | 'identity';
type LegalGalleryKey =
  | 'pucc'
  | 'insurance'
  | 'rc'
  | 'fitness'
  | 'roadTax'
  | 'numberPlate'
  | 'pdiReport'
  | 'tyreWarranty';

type LegalGalleryItem = {
  key: LegalGalleryKey;
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  accent: string;
};

const TAB_CONFIG: Array<{
  key: CarSpecTab;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accent: string;
}> = [
    { key: 'health', label: 'Health', icon: 'heart-pulse', accent: '#10B981' },
    { key: 'on_road', label: 'On Road', icon: 'shield-car', accent: '#F97316' },
    { key: 'identity', label: 'Identity', icon: 'card-account-details', accent: '#0D9488' },
  ];

const FIELD_ICONS: Partial<Record<CarSpecEditableFieldKey, keyof typeof MaterialCommunityIcons.glyphMap>> = {
  lastMaintenanceDate: 'wrench',
  lastCoolantRefillOn: 'water',
  lastEngineOilChangedOn: 'oil',
  lastBrakeFluidChangedOn: 'car-brake-fluid-level',
  lastGearboxOilChangedOn: 'cog',
  lastAirFilterChangedOn: 'air-filter',
  lastOilFilterChangedOn: 'filter',
  lastAcFilterChangedOn: 'fan',
  lastFuelFilterChangedOn: 'fuel',
  lastSparkPlugsChangedOn: 'flash',
  lastBatteryChangedOn: 'car-battery',
  lastBrakePadsChangedOn: 'car-brake-alert',
  lastWheelAlignmentOn: 'tire',
  puccExpireDate: 'leaf',
  insuranceValidUpTo: 'shield-check',
  taxValidUpTo: 'receipt-text-outline',
  fitnessValidUpTo: 'certificate',
};

const HEALTH_EDITABLE_CONFIG: { key: CarSpecEditableFieldKey; label: string; intervalKm?: number }[] = [
  { key: 'lastMaintenanceDate', label: 'Last Maintenance' },
  { key: 'lastCoolantRefillOn', label: 'Coolant' },
  { key: 'lastEngineOilChangedOn', label: 'Engine Oil' },
  { key: 'lastBrakeFluidChangedOn', label: 'Brake Fluid' },
  { key: 'lastGearboxOilChangedOn', label: 'Gearbox Oil' },
  { key: 'lastAirFilterChangedOn', label: 'Engine air filter' },
  { key: 'lastAcFilterChangedOn', label: 'Cabin air / AC filter' },
  { key: 'lastOilFilterChangedOn', label: 'Engine oil filter' },
  { key: 'lastFuelFilterChangedOn', label: 'Fuel filter' },
  { key: 'lastSparkPlugsChangedOn', label: 'Spark Plugs' },
  { key: 'lastBatteryChangedOn', label: 'Battery' },
  { key: 'lastBrakePadsChangedOn', label: 'Brake Pads' },
  { key: 'lastWheelAlignmentOn', label: 'Wheel Alignment', intervalKm: 10000 },
];

const ON_ROAD_EDITABLE_CONFIG: { key: CarSpecEditableFieldKey; label: string }[] = [
  { key: 'puccExpireDate', label: 'PUCC' },
  { key: 'insuranceValidUpTo', label: 'Insurance' },
  { key: 'taxValidUpTo', label: 'Road Tax' },
  { key: 'fitnessValidUpTo', label: 'Fitness' },
];

const LEGAL_GALLERY_ITEMS: LegalGalleryItem[] = [
  { key: 'pucc', title: 'PUCC', subtitle: 'Pollution certificate', icon: 'eco', accent: '#10B981' },
  { key: 'insurance', title: 'Insurance', subtitle: 'Policy document', icon: 'policy', accent: '#0EA5E9' },
  { key: 'rc', title: 'RC', subtitle: 'Registration cert', icon: 'description', accent: '#2563EB' },
  { key: 'fitness', title: 'Fitness', subtitle: 'Fitness certificate', icon: 'verified', accent: '#F59E0B' },
  { key: 'roadTax', title: 'Road Tax', subtitle: 'Tax payment proof', icon: 'receipt-long', accent: '#8B5CF6' },
  { key: 'numberPlate', title: 'Number Plate', subtitle: 'Plate photo', icon: 'directions-car', accent: '#475569' },
  { key: 'pdiReport', title: 'PDI Report', subtitle: 'Inspection report', icon: 'fact-check', accent: '#EF4444' },
  { key: 'tyreWarranty', title: 'Tyre Warranty', subtitle: 'Yokohama card', icon: 'settings', accent: '#0284C7' },
];

async function openFileByUri(localUri: string, mimeType: string, cacheFileName: string): Promise<void> {
  if (Platform.OS === 'android') {
    const cacheUri = (FileSystem.cacheDirectory ?? '') + cacheFileName;
    await FileSystem.copyAsync({ from: localUri, to: cacheUri });
    const contentUri = await FileSystem.getContentUriAsync(cacheUri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1,
      type: mimeType,
    });
  } else {
    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      AppAlert.alert('Not supported', 'File sharing is not available on this device.');
      return;
    }
    const uti = mimeType === 'application/pdf' ? 'com.adobe.pdf' : undefined;
    await Sharing.shareAsync(localUri, { mimeType, ...(uti ? { UTI: uti } : {}) });
  }
}

const BUNDLED_ASSETS: Partial<Record<CarDocumentKey, { module: number; cacheFileName: string; mimeType: string }>> = {
  pdiReport: { module: pdiReportPdf, cacheFileName: 'pdi_report.pdf', mimeType: 'application/pdf' },
  insurance: { module: insurancePdf, cacheFileName: 'insurance.pdf', mimeType: 'application/pdf' },
  rc: { module: rcPdf, cacheFileName: 'rc.pdf', mimeType: 'application/pdf' },
  numberPlate: { module: numberPlateJpg, cacheFileName: 'number_plate.jpg', mimeType: 'image/jpeg' },
  tyreWarranty: { module: tyre_warranty, cacheFileName: 'tyre_warranty.pdf', mimeType: 'application/pdf' },
};

async function openDocument(docKey: CarDocumentKey, docTitle: string): Promise<void> {
  try {
    const localDoc = await getLocalDocument(docKey);
    if (localDoc) {
      const ext = localDoc.fileName.split('.').pop() ?? 'pdf';
      await openFileByUri(localDoc.localUri, localDoc.mimeType, `${docKey}_user.${ext}`);
      return;
    }

    const bundled = BUNDLED_ASSETS[docKey];
    if (bundled) {
      const asset = Asset.fromModule(bundled.module);
      await asset.downloadAsync();
      if (!asset.localUri) {
        AppAlert.alert('Error', `Could not load ${docTitle}.`);
        return;
      }
      await openFileByUri(asset.localUri, bundled.mimeType, bundled.cacheFileName);
      return;
    }

    AppAlert.alert('No document', `No ${docTitle} document is available yet. Attach one using the upload button in the gallery.`);
  } catch {
    AppAlert.alert('Error', `Failed to open ${docTitle}.`);
  }
}

function getGalleryKeyForSpecField(field: CarSpecEditableFieldKey): LegalGalleryKey | null {
  if (field === 'puccExpireDate') return 'pucc';
  if (field === 'insuranceValidUpTo') return 'insurance';
  if (field === 'fitnessValidUpTo') return 'fitness';
  if (field === 'taxValidUpTo') return 'roadTax';
  return null;
}

function parseExistingDate(value: string): Date {
  const parsed = dayjs(normalizeIndianDate(value), INDIA_DATE_FORMAT, true);
  if (!parsed.isValid()) {
    return new Date();
  }
  return parsed.toDate();
}

const MAINTENANCE_INTERVALS_DAYS: Partial<Record<CarSpecEditableFieldKey, number>> = {
  lastMaintenanceDate: 180,
  lastCoolantRefillOn: 730,
  lastEngineOilChangedOn: 365,
  lastBrakeFluidChangedOn: 730,
  lastGearboxOilChangedOn: 1825,
  lastAirFilterChangedOn: 365,
  lastOilFilterChangedOn: 365,
  lastAcFilterChangedOn: 365,
  lastFuelFilterChangedOn: 1095,
  lastSparkPlugsChangedOn: 1095,
  lastBatteryChangedOn: 1095,
  lastBrakePadsChangedOn: 730,
  lastWheelAlignmentOn: 365,
};

type TrafficLightColor = 'green' | 'yellow' | 'orange' | 'red';

function convertDaysToYMD(days: number): { years: number; months: number; days: number } {
  const years = Math.floor(days / 365);
  const remainingDaysAfterYears = days % 365;
  const months = Math.floor(remainingDaysAfterYears / 30);
  const remainingDays = remainingDaysAfterYears % 30;
  return { years, months, days: remainingDays };
}

function formatYMD({ years, months, days }: { years: number; months: number; days: number }): string {
  const parts = [];
  if (years > 0) parts.push(`${years}Y`);
  if (months > 0) parts.push(`${months}M`);
  if (days > 0) parts.push(`${days}D`);
  return parts.length > 0 ? parts.join(' ') : '0D';
}

function getTrafficLightStatus(
  value: string,
  fieldKey: CarSpecEditableFieldKey,
  isExpiryDate: boolean,
): { color: TrafficLightColor; hex: string; rgba: string; text: string; remainingDays: number } | null {
  if (value === 'Not set' || !value) {
    return null;
  }
  const parsed = dayjs(normalizeIndianDate(value), INDIA_DATE_FORMAT, true);
  if (!parsed.isValid()) {
    return null;
  }

  const today = dayjs().startOf('day');
  const dueDate = !isExpiryDate
    ? parsed.add(MAINTENANCE_INTERVALS_DAYS[fieldKey] ?? 365, 'day').startOf('day')
    : parsed.startOf('day');
  const remainingDays = dueDate.diff(today, 'day');

  let color: TrafficLightColor = 'green';
  let hex = '#10B981';
  let rgba = 'rgba(16, 185, 129, 0.14)';

  if (remainingDays <= 0) {
    color = 'red';
    hex = '#EF4444';
    rgba = 'rgba(239, 68, 68, 0.14)';
  } else if (remainingDays <= 15) {
    color = 'orange';
    hex = '#F97316';
    rgba = 'rgba(249, 115, 22, 0.14)';
  } else if (remainingDays <= 60) {
    color = 'yellow';
    hex = '#EAB308';
    rgba = 'rgba(234, 179, 8, 0.14)';
  }

  const statusText =
    remainingDays < 0
      ? `Overdue ${formatYMD(convertDaysToYMD(Math.abs(remainingDays)))}`
      : remainingDays === 0
        ? 'Due today'
        : `${formatYMD(convertDaysToYMD(remainingDays))} left`;

  return { color, hex, rgba, text: statusText, remainingDays };
}

const WHEEL_ALIGNMENT_CHECK_KM = 8000;
const WHEEL_ALIGNMENT_INTERVAL_KM = 10000;

const TRAFFIC_LIGHT_SEVERITY: Record<TrafficLightColor, number> = {
  green: 0,
  yellow: 1,
  orange: 2,
  red: 3,
};

function getWheelAlignmentStatus(
  lastAlignmentDate: string,
  lastAlignmentOdometer: number | undefined,
  currentOdometer: number,
): { color: TrafficLightColor; hex: string; rgba: string; text: string; remainingKm?: number; remainingDays?: number } | null {
  const timeStatus = getTrafficLightStatus(lastAlignmentDate, 'lastWheelAlignmentOn', false);

  let kmStatus: { color: TrafficLightColor; hex: string; rgba: string; text: string; remainingKm: number } | null = null;
  if (lastAlignmentOdometer !== undefined && lastAlignmentOdometer > 0) {
    const kmDriven = currentOdometer - lastAlignmentOdometer;
    const remainingKm = WHEEL_ALIGNMENT_INTERVAL_KM - kmDriven;
    const soonThresholdKm = WHEEL_ALIGNMENT_INTERVAL_KM - WHEEL_ALIGNMENT_CHECK_KM;

    let color: TrafficLightColor = 'green';
    let hex = '#10B981';
    let rgba = 'rgba(16, 185, 129, 0.14)';

    if (remainingKm <= 0) {
      color = 'red';
      hex = '#EF4444';
      rgba = 'rgba(239, 68, 68, 0.14)';
    } else if (remainingKm <= soonThresholdKm / 2) {
      color = 'orange';
      hex = '#F97316';
      rgba = 'rgba(249, 115, 22, 0.14)';
    } else if (remainingKm <= soonThresholdKm) {
      color = 'yellow';
      hex = '#EAB308';
      rgba = 'rgba(234, 179, 8, 0.14)';
    }

    const statusText =
      remainingKm < 0
        ? `Overdue ${Math.abs(remainingKm).toLocaleString()} km`
        : remainingKm === 0
          ? 'Due now'
          : `${remainingKm.toLocaleString()} km left`;

    kmStatus = { color, hex, rgba, text: statusText, remainingKm };
  }

  if (!kmStatus) return timeStatus;
  if (!timeStatus) return kmStatus;

  const kmSeverity = TRAFFIC_LIGHT_SEVERITY[kmStatus.color];
  const timeSeverity = TRAFFIC_LIGHT_SEVERITY[timeStatus.color];
  if (kmSeverity !== timeSeverity) {
    return kmSeverity > timeSeverity ? kmStatus : timeStatus;
  }

  // Same urgency band: show whichever limit (10,000 km vs 1 year) is closer.
  const kmRatio = kmStatus.remainingKm / WHEEL_ALIGNMENT_INTERVAL_KM;
  const timeRatio = timeStatus.remainingDays / (MAINTENANCE_INTERVALS_DAYS.lastWheelAlignmentOn ?? 365);
  return kmRatio <= timeRatio ? kmStatus : timeStatus;
}

function pairItems<T>(items: T[]): T[][] {
  const pairs: T[][] = [];
  for (let index = 0; index < items.length; index += 2) {
    pairs.push(items.slice(index, index + 2));
  }
  return pairs;
}

export function CarInfoBottomSheet({
  visible,
  carSpec,
  lastOdometer,
  onClose,
  onSaveFieldEdit,
}: CarInfoBottomSheetProps) {
  const { colors, isDark } = useAppTheme();
  const secondarySurfaceColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';

  const entries = useAppStore((state) => state.entries);
  const currentUser = useAppStore((state) => state.currentUser);
  const [rendered, setRendered] = useState(visible);
  const [activeTab, setActiveTab] = useState<CarSpecTab>('on_road');
  const [activeField, setActiveField] = useState<CarSpecEditableFieldKey | null>(null);
  const [selectedGalleryItem, setSelectedGalleryItem] = useState<LegalGalleryKey | null>(null);
  const [draftDate, setDraftDate] = useState<Date>(new Date());
  const [draftCost, setDraftCost] = useState('');
  const [draftOdometer, setDraftOdometer] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const activeTabMeta = TAB_CONFIG.find((t) => t.key === activeTab) ?? TAB_CONFIG[0];
  const tabAccent = activeTabMeta.accent;

  const pickAndUploadDocument = useCallback(
    async (docKey: CarDocumentKey, docTitle: string) => {
      try {
        const result = await DocumentPicker.getDocumentAsync({
          type: ['application/pdf', 'image/*'],
          copyToCacheDirectory: true,
        });

        if (result.canceled || !result.assets || result.assets.length === 0) return;

        const pickedFile = result.assets[0];
        if (!pickedFile.uri || !pickedFile.name) {
          AppAlert.alert('Error', 'Could not read the selected file.');
          return;
        }

        if (pickedFile.size && pickedFile.size > 5 * 1024 * 1024) {
          AppAlert.alert(
            'File too large',
            `The selected file is ${(pickedFile.size / (1024 * 1024)).toFixed(1)} MB. Please choose a file under 5 MB to ensure reliable sync.`,
          );
          return;
        }

        setIsUploading(true);
        const mimeType = pickedFile.mimeType ?? 'application/pdf';
        const { localDoc, base64Data } = await saveDocumentFromUri(
          docKey,
          pickedFile.uri,
          pickedFile.name,
          mimeType,
        );

        try {
          await pushDocumentToRealtimeDb(docKey, {
            data: base64Data,
            fileName: localDoc.fileName,
            mimeType: localDoc.mimeType,
            uploadedAt: Date.now(),
            uploadedByUserId: currentUser?.id ?? 'unknown',
            uploadedByUserName: currentUser?.name ?? 'Unknown',
          });
          AppAlert.alert('Uploaded', `${docTitle} has been saved and will sync to other devices.`);
        } catch {
          AppAlert.alert(
            'Saved locally',
            `${docTitle} was saved on this device but could not be synced. It will retry on next sync.`,
          );
        }
      } catch {
        AppAlert.alert('Error', `Failed to upload ${docTitle}.`);
      } finally {
        setIsUploading(false);
      }
    },
    [currentUser],
  );

  const translateY = useRef(new Animated.Value(480)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) translateY.setValue(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 120 || gestureState.vy > 1.5) {
          Animated.parallel([
            Animated.timing(translateY, { toValue: 480, duration: 200, useNativeDriver: true }),
            Animated.timing(overlayOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
          ]).start(() => onClose());
        } else {
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            tension: 120,
            friction: 14,
          }).start();
        }
      },
    }),
  ).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      translateY.setValue(480);
      overlayOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 65, friction: 11 }),
        Animated.timing(overlayOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]).start();
      return;
    }

    Animated.parallel([
      Animated.timing(translateY, { toValue: 480, duration: 200, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      setRendered(false);
      setActiveField(null);
      setActiveTab('on_road');
      setSelectedGalleryItem(null);
      setDraftCost('');
      setDraftOdometer('');
      setShowDatePicker(false);
    });
  }, [overlayOpacity, translateY, visible]);

  const healthRows = useMemo<SpecRow[]>(
    () =>
      HEALTH_EDITABLE_CONFIG.map((item) => ({
        key: item.key,
        label: item.label,
        value: carSpec[item.key],
        editable: true,
      })),
    [carSpec],
  );
  const onRoadRows = useMemo<SpecRow[]>(
    () =>
      ON_ROAD_EDITABLE_CONFIG.map((item) => ({
        key: item.key,
        label: item.label,
        value: carSpec[item.key],
        editable: true,
      })),
    [carSpec],
  );
  const identityRows = useMemo<SpecRow[]>(
    () => [
      { key: 'purchasedOn', label: 'Purchased On', value: carSpec.purchasedOn, editable: false },
      { key: 'registrationDate', label: 'Reg Date', value: carSpec.registrationDate, editable: false },
      { key: 'chassisNumber', label: 'Chassis No', value: carSpec.chassisNumber, editable: false, canCopy: true },
      { key: 'engineNumber', label: 'Engine No', value: carSpec.engineNumber, editable: false, canCopy: true },
      { key: 'manufacturingYear', label: 'Manufactured', value: carSpec.manufacturingYear, editable: false },
      { key: 'registrationYear', label: 'Registered', value: carSpec.registrationYear, editable: false },
      { key: 'initialOdometer', label: 'Initial Odo', value: `${carSpec.initialOdometer} km`, editable: false },
      { key: 'carColor', label: 'Colour', value: carSpec.carColor, editable: false },
    ],
    [carSpec],
  );

  // Quick summary counts for the Health tab
  const healthSummary = useMemo(() => {
    let ok = 0;
    let soon = 0;
    let overdue = 0;
    for (const item of HEALTH_EDITABLE_CONFIG) {
      const status =
        item.key === 'lastWheelAlignmentOn'
          ? getWheelAlignmentStatus(carSpec.lastWheelAlignmentOn, carSpec.lastWheelAlignmentOdometer, lastOdometer)
          : getTrafficLightStatus(carSpec[item.key], item.key, false);
      if (!status) continue;
      if (status.color === 'red') overdue += 1;
      else if (status.color === 'orange' || status.color === 'yellow') soon += 1;
      else ok += 1;
    }
    return { ok, soon, overdue };
  }, [carSpec, lastOdometer]);

  const activeRows = activeTab === 'health' ? healthRows : activeTab === 'on_road' ? onRoadRows : identityRows;
  const selectedGalleryCard = useMemo(
    () => LEGAL_GALLERY_ITEMS.find((item) => item.key === selectedGalleryItem) ?? null,
    [selectedGalleryItem],
  );
  const editableRows = useMemo(() => activeRows.filter((row) => row.editable), [activeRows]);
  const identityPairs = useMemo(() => pairItems(identityRows), [identityRows]);
  const galleryPairs = useMemo(() => pairItems(LEGAL_GALLERY_ITEMS), []);

  const fastagData = useMemo(() => {
    let totalRecharges = 0;
    let totalTolls = 0;

    for (const entry of entries) {
      if (entry.type !== 'expense' || typeof entry.cost !== 'number') continue;
      const titleLower = (entry.expenseTitle ?? '').toLowerCase();
      const isFastagRecharge =
        (titleLower.includes('fastag') || titleLower.includes('fast tag')) &&
        titleLower.includes('recharge');

      if (isFastagRecharge) totalRecharges += entry.cost;
      if (entry.expenseCategory === 'fasttag_toll_paid') totalTolls += entry.cost;
    }
    return { balance: totalRecharges - totalTolls };
  }, [entries]);

  const annualPassData = useMemo(() => {
    const purchases = entries.filter(
      (entry) => entry.type === 'expense' && entry.expenseCategory === 'annual_pass_purchase',
    );
    if (purchases.length === 0) return null;

    const currentPass = [...purchases].sort((a, b) => a.createdAt - b.createdAt)[purchases.length - 1];

    let used = 0;
    for (const entry of entries) {
      if (entry.type !== 'expense' || entry.expenseCategory !== 'annual_pass_deduction') continue;
      const crossings =
        typeof entry.annualPassCrossings === 'number' && entry.annualPassCrossings > 0
          ? entry.annualPassCrossings
          : 1;
      if (entry.annualPassId) {
        if (entry.annualPassId === currentPass.id) used += crossings;
      } else if (entry.createdAt >= currentPass.createdAt) {
        used += crossings;
      }
    }

    const max =
      typeof currentPass.annualPassMaxTrips === 'number' && currentPass.annualPassMaxTrips > 0
        ? currentPass.annualPassMaxTrips
        : 200;
    const expiryDay = currentPass.annualPassExpiryDate ? dayjs(currentPass.annualPassExpiryDate) : null;
    const expired = expiryDay ? expiryDay.isBefore(dayjs(), 'day') : false;
    const exhausted = used >= max;

    return {
      used,
      max,
      remaining: Math.max(0, max - used),
      progress: Math.min(100, (used / max) * 100),
      expired,
      exhausted,
      alert: expired || exhausted,
      expiryLabel: expiryDay ? expiryDay.format(INDIA_DATE_FORMAT) : '—',
    };
  }, [entries]);

  const beginEdit = (field: CarSpecEditableFieldKey) => {
    if (activeField === field) {
      cancelEdit();
      return;
    }
    setActiveField(field);
    setDraftDate(parseExistingDate(carSpec[field]));
    setDraftCost('');
    const initialOdometer =
      field === 'lastWheelAlignmentOn' && carSpec.lastWheelAlignmentOdometer > 0
        ? carSpec.lastWheelAlignmentOdometer
        : lastOdometer;
    setDraftOdometer(String(initialOdometer));
    setShowDatePicker(false);
  };

  const cancelEdit = () => {
    setActiveField(null);
    setDraftCost('');
    setDraftOdometer('');
    setShowDatePicker(false);
  };

  const saveEdit = () => {
    if (!activeField) return;
    const nextValue = dayjs(draftDate).format(INDIA_DATE_FORMAT);
    const config = [...HEALTH_EDITABLE_CONFIG, ...ON_ROAD_EDITABLE_CONFIG].find(
      (item) => item.key === activeField,
    );
    if (!config) return;

    const isWheelAlignmentField = activeField === 'lastWheelAlignmentOn';
    const trimmedCost = draftCost.trim();
    const parsedCost = trimmedCost ? Number(trimmedCost) : 0;
    const parsedOdometer = isWheelAlignmentField ? Number(draftOdometer) : lastOdometer;

    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      AppAlert.alert('Invalid cost', 'Enter a valid non-negative cost (0 if no amount was paid).');
      return;
    }

    const dateUnchanged = carSpec[activeField] === nextValue;
    const wheelAlignmentOdoChanged =
      isWheelAlignmentField &&
      Number.isFinite(parsedOdometer) &&
      parsedOdometer !== carSpec.lastWheelAlignmentOdometer;
    const willLogPaidEntry = parsedCost > 0;

    if (dateUnchanged && !wheelAlignmentOdoChanged && !willLogPaidEntry) {
      cancelEdit();
      return;
    }
    if (isWheelAlignmentField && (!Number.isFinite(parsedOdometer) || parsedOdometer <= 0)) {
      AppAlert.alert('Invalid odometer', 'Enter a valid odometer reading for wheel alignment.');
      return;
    }

    const isExpiryField = ON_ROAD_EDITABLE_CONFIG.some((item) => item.key === activeField);
    // For expiry fields (PUCC, Insurance, Road Tax, Fitness), the picked date
    // is a future validity date — log the timeline entry as of now so it
    // doesn't stay pinned at the top of the timeline.
    const entryDate = isExpiryField ? Date.now() : Math.min(draftDate.getTime(), Date.now());

    onSaveFieldEdit({
      field: activeField,
      label: config.label,
      previousValue: carSpec[activeField],
      value: nextValue,
      odometer: parsedOdometer,
      cost: parsedCost,
      wheelAlignmentOdometer: isWheelAlignmentField ? parsedOdometer : undefined,
      entryDate,
    });
    cancelEdit();
  };

  const handleDatePickerChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (event.type === 'dismissed') {
      setShowDatePicker(false);
      return;
    }
    if (selectedDate) setDraftDate(selectedDate);
    if (Platform.OS !== 'ios') setShowDatePicker(false);
  };

  const copyValue = async (label: string, value: string) => {
    try {
      await Clipboard.setStringAsync(value);
      AppAlert.alert('Copied', `${label} copied to clipboard.`);
    } catch {
      AppAlert.alert('Copy failed', `Could not copy ${label.toLowerCase()}.`);
    }
  };

  if (!rendered) return null;

  const isGridTab = activeTab === 'health' || activeTab === 'on_road';

  return (
    <Modal transparent statusBarTranslucent animationType="none" visible={rendered} onRequestClose={onClose}>
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <View style={styles.sheetAnchor}>
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: colors.background, transform: [{ translateY }] },
          ]}
        >
          {/* Animated liquid orbs + subtle top wash clipped cleanly inside sheet */}
          <View pointerEvents="none" style={styles.sheetBgClip}>
            <LiquidOrbsBackground primaryColor={tabAccent} />
            <LinearGradient
              colors={[`${tabAccent}${isDark ? '24' : '1A'}`, 'transparent']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.sheetTopWash}
            />
          </View>

          <View {...panResponder.panHandlers}>
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.16)' }]} />
            </View>

            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <View style={styles.eyebrowRow}>
                  <Text style={[styles.eyebrow, { color: tabAccent }]}>CAR SPECS</Text>
                  <View style={[styles.regPill, { backgroundColor: secondarySurfaceColor, borderColor: colors.border }]}>
                    <Text style={[styles.regPillText, { color: colors.textSecondary }]}>
                      {carSpec.registrationNumber}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                  {carSpec.model}
                </Text>
              </View>

              <Pressable
                onPress={onClose}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                ]}
              >
                <MaterialIcons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Segmented Tabs with Icons */}
          <View style={[styles.tabRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {TAB_CONFIG.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => {
                    setActiveTab(tab.key);
                    setActiveField(null);
                    setShowDatePicker(false);
                  }}
                  style={[
                    styles.tabButton,
                    active && { backgroundColor: `${tab.accent}1A`, borderColor: `${tab.accent}55` },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={tab.icon}
                    size={16}
                    color={active ? tab.accent : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.tabButtonText,
                      { color: active ? tab.accent : colors.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <KeyboardAwareScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.contentWrap}
            keyboardShouldPersistTaps="handled"
            enableOnAndroid
          >
            {/* ── Health Overview Strip ── */}
            {activeTab === 'health' && (
              <View style={styles.healthSummaryRow}>
                <View style={[styles.summaryPill, { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.28)' }]}>
                  <View style={[styles.summaryDot, { backgroundColor: '#10B981' }]} />
                  <Text style={[styles.summaryText, { color: '#10B981' }]}>{healthSummary.ok} OK</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: 'rgba(245, 158, 11, 0.12)', borderColor: 'rgba(245, 158, 11, 0.28)' }]}>
                  <View style={[styles.summaryDot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={[styles.summaryText, { color: '#F59E0B' }]}>{healthSummary.soon} Soon</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: 'rgba(239, 68, 68, 0.28)' }]}>
                  <View style={[styles.summaryDot, { backgroundColor: '#EF4444' }]} />
                  <Text style={[styles.summaryText, { color: '#EF4444' }]}>{healthSummary.overdue} Overdue</Text>
                </View>
              </View>
            )}

            {/* ── On Road FASTag & Annual Pass Smart Card (Top Spotlight) ── */}
            {activeTab === 'on_road' && (
              <LinearGradient
                colors={['#0F172A', '#1E293B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.fastagSmartCard}
              >
                <View style={styles.fastagCardTop}>
                  <View style={styles.fastagLogoBlock}>
                    <Image source={fastagLogo} style={styles.fastagLogoImage} />
                  </View>
                  <View style={styles.contactlessBadge}>
                    <MaterialCommunityIcons name="contactless-payment" size={20} color="#FFFFFF" />
                  </View>
                </View>

                <View style={styles.fastagCardBottom}>
                  <View>
                    <Text style={styles.fastagLabel}>WALLET BALANCE</Text>
                    <Text
                      style={[
                        styles.fastagAmount,
                        { color: fastagData.balance > 100 ? '#FFFFFF' : '#FCA5A5' },
                      ]}
                    >
                      ₹ {fastagData.balance.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="car-connected"
                    size={62}
                    color="#FFFFFF"
                    style={styles.fastagWatermark}
                  />
                </View>

                {annualPassData && (
                  <View style={styles.fastagPassSection}>
                    <View style={styles.fastagPassRow}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={styles.passTitleRow}>
                          <Text style={styles.fastagLabel}>NHAI ANNUAL PASS</Text>
                          <View
                            style={[
                              styles.passStatusChip,
                              {
                                backgroundColor: annualPassData.alert
                                  ? 'rgba(239,68,68,0.22)'
                                  : 'rgba(16,185,129,0.22)',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.passStatusChipText,
                                { color: annualPassData.alert ? '#FCA5A5' : '#6EE7B7' },
                              ]}
                            >
                              {annualPassData.expired
                                ? 'EXPIRED'
                                : annualPassData.exhausted
                                  ? 'USED UP'
                                  : `${annualPassData.remaining} LEFT`}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.passMetaRow}>
                          <Text style={[styles.fastagPassCount, annualPassData.alert && styles.fastagPassAlert]}>
                            {annualPassData.used}
                            <Text style={styles.fastagPassMax}>/{annualPassData.max}</Text>
                          </Text>
                          <Text
                            style={[styles.fastagPassExpiry, annualPassData.alert && styles.fastagPassAlert]}
                            numberOfLines={1}
                          >
                            {annualPassData.expired ? 'Expired ' : 'Valid till '}
                            {annualPassData.expiryLabel}
                          </Text>
                        </View>

                        <View style={styles.passBarTrack}>
                          <View
                            style={[
                              styles.passBarFill,
                              {
                                width: `${annualPassData.progress}%`,
                                backgroundColor: annualPassData.alert ? '#F87171' : '#34D399',
                              },
                            ]}
                          />
                        </View>
                      </View>
                    </View>
                  </View>
                )}
              </LinearGradient>
            )}

            {/* ── Editable Spec Cards (2-column pairs, full width when editing) ── */}
            {isGridTab && (
              <View style={styles.gridWrap}>
                {editableRows.map((row) => {
                  const isActive = row.key === activeField;
                  const isWheelAlignment = row.key === 'lastWheelAlignmentOn';
                  const status = isWheelAlignment
                    ? getWheelAlignmentStatus(carSpec.lastWheelAlignmentOn, carSpec.lastWheelAlignmentOdometer, lastOdometer)
                    : getTrafficLightStatus(row.value, row.key as CarSpecEditableFieldKey, activeTab === 'on_road');
                  const viewKey = activeTab === 'on_road' ? getGalleryKeyForSpecField(row.key as CarSpecEditableFieldKey) : null;
                  const fieldIcon = FIELD_ICONS[row.key as CarSpecEditableFieldKey] ?? 'calendar';
                  const statusAccent = status?.hex ?? tabAccent;

                  return (
                    <View
                      key={row.key}
                      style={[
                        styles.rowCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: isActive
                            ? tabAccent
                            : status
                              ? `${status.hex}33`
                              : colors.border,
                        },
                        isActive ? styles.gridCardFull : styles.gridCardHalf,
                      ]}
                    >
                      <View style={styles.compactHeaderRow}>
                        <View
                          style={[
                            styles.fieldIconBadge,
                            { backgroundColor: `${statusAccent}1A` },
                          ]}
                        >
                          <MaterialCommunityIcons name={fieldIcon} size={15} color={statusAccent} />
                        </View>

                        <View style={styles.compactActionsRow}>
                          {viewKey && (
                            <Pressable
                              onPress={() => {
                                const galleryItem = LEGAL_GALLERY_ITEMS.find((g) => g.key === viewKey);
                                void openDocument(viewKey as CarDocumentKey, galleryItem?.title ?? viewKey);
                              }}
                              style={[styles.actionIconBtn, { backgroundColor: secondarySurfaceColor }]}
                            >
                              <MaterialIcons name="image" size={14} color={colors.textPrimary} />
                            </Pressable>
                          )}
                          <Pressable
                            onPress={() => beginEdit(row.key as CarSpecEditableFieldKey)}
                            style={[
                              styles.actionIconBtn,
                              { backgroundColor: isActive ? tabAccent : secondarySurfaceColor },
                            ]}
                          >
                            <MaterialIcons
                              name={isActive ? 'close' : 'edit'}
                              size={14}
                              color={isActive ? '#FFFFFF' : colors.textPrimary}
                            />
                          </Pressable>
                        </View>
                      </View>

                      <View style={styles.cardBody}>
                        <Text style={[styles.rowLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                          {row.label}
                        </Text>
                        <Text style={[styles.rowValue, { color: colors.textPrimary }]} numberOfLines={1}>
                          {row.value}
                        </Text>
                        {isWheelAlignment && carSpec.lastWheelAlignmentOdometer > 0 && (
                          <Text style={[styles.alignmentOdoCaption, { color: colors.textSecondary }]} numberOfLines={1}>
                            At {carSpec.lastWheelAlignmentOdometer.toLocaleString()} km
                          </Text>
                        )}
                        {status && (
                          <View style={[styles.statusPill, { backgroundColor: status.rgba }]}>
                            <View style={[styles.statusDot, { backgroundColor: status.hex }]} />
                            <Text style={[styles.statusPillText, { color: status.hex }]} numberOfLines={1}>
                              {status.text}
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Inline Editor */}
                      {isActive && (
                        <View style={[styles.editCard, { backgroundColor: secondarySurfaceColor, borderColor: colors.border }]}>
                          <View style={[styles.editorBadgeRow, { backgroundColor: `${tabAccent}14` }]}>
                            <MaterialIcons name={activeTab === 'on_road' ? 'event-available' : 'history'} size={13} color={tabAccent} />
                            <Text style={[styles.editorHintText, { color: tabAccent }]} numberOfLines={1}>
                              {activeTab === 'on_road'
                                ? 'Expiry date saved · Logged today'
                                : `Backdated allowed · Current ${lastOdometer} km`}
                            </Text>
                          </View>

                          <Pressable
                            style={[styles.dateSelect, { backgroundColor: colors.card, borderColor: colors.border }]}
                            onPress={() => setShowDatePicker((prev) => !prev)}
                          >
                            <View style={[styles.fieldIconBadge, { backgroundColor: `${tabAccent}1A` }]}>
                              <MaterialIcons name="calendar-today" size={14} color={tabAccent} />
                            </View>
                            <View style={{ flex: 1, gap: 1 }}>
                              <Text style={[styles.dateLabel, { color: colors.textSecondary }]}>
                                {activeTab === 'on_road' ? 'EXPIRY DATE' : 'DATE'}
                              </Text>
                              <Text style={[styles.dateValue, { color: colors.textPrimary }]}>
                                {dayjs(draftDate).format(INDIA_DATE_FORMAT)}
                              </Text>
                            </View>
                            <MaterialIcons name="chevron-right" size={18} color={colors.textSecondary} />
                          </Pressable>

                          {showDatePicker && (
                            <View style={[styles.customDatePicker, { backgroundColor: colors.card }]}>
                              <DateTimePicker
                                mode="date"
                                value={draftDate}
                                accentColor={Platform.OS === 'ios' ? colors.textPrimary : (isDark ? '#60A5FA' : '#2563EB')}
                                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                                onChange={handleDatePickerChange}
                                positiveButton={Platform.OS === 'android' ? { label: 'Save', textColor: isDark ? '#60A5FA' : '#2563EB' } : undefined}
                                negativeButton={Platform.OS === 'android' ? { label: 'Cancel', textColor: isDark ? '#94A3B8' : '#64748B' } : undefined}
                                textColor={Platform.OS === 'ios' ? colors.textPrimary : undefined}
                                themeVariant={isDark ? 'dark' : 'light'}
                              />
                              {Platform.OS === 'ios' && (
                                <Pressable
                                  onPress={() => setShowDatePicker(false)}
                                  style={[styles.datePickerDoneBtn, { backgroundColor: secondarySurfaceColor }]}
                                >
                                  <Text style={[styles.datePickerDoneText, { color: colors.textPrimary }]}>Done</Text>
                                </Pressable>
                              )}
                            </View>
                          )}

                          {isWheelAlignment && (
                            <OdometerDigitInput
                              label="Alignment Odometer (km)"
                              value={draftOdometer}
                              onChangeText={setDraftOdometer}
                            />
                          )}

                          <AppTextField
                            label="Cost (₹)"
                            value={draftCost}
                            onChangeText={setDraftCost}
                            keyboardType="decimal-pad"
                            placeholder="0 (timeline entry added if > 0)"
                          />

                          {viewKey && (
                            <Pressable
                              onPress={() => void pickAndUploadDocument(viewKey as CarDocumentKey, row.label)}
                              disabled={isUploading}
                              style={({ pressed }) => [
                                styles.attachDocBtn,
                                {
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                  opacity: pressed || isUploading ? 0.65 : 1,
                                },
                              ]}
                            >
                              {isUploading ? (
                                <ActivityIndicator size={15} color={tabAccent} />
                              ) : (
                                <MaterialIcons name="cloud-upload" size={16} color={tabAccent} />
                              )}
                              <Text style={[styles.attachDocBtnText, { color: colors.textPrimary }]}>
                                {isUploading ? 'UPLOADING…' : `ATTACH ${row.label.toUpperCase()} DOC`}
                              </Text>
                            </Pressable>
                          )}

                          <View style={styles.editorActions}>
                            <Pressable
                              onPress={cancelEdit}
                              style={({ pressed }) => [
                                styles.pillActionBtn,
                                { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                              ]}
                            >
                              <Text style={[styles.pillActionBtnText, { color: colors.textSecondary }]}>CANCEL</Text>
                            </Pressable>
                            <Pressable
                              onPress={saveEdit}
                              style={({ pressed }) => [
                                styles.pillActionBtn,
                                { backgroundColor: tabAccent, borderColor: tabAccent, opacity: pressed ? 0.82 : 1 },
                              ]}
                            >
                              <MaterialIcons name="check" size={16} color="#FFFFFF" />
                              <Text style={[styles.pillActionBtnText, { color: '#FFFFFF' }]}>SAVE</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {/* ── Tyre Health Section (Health Tab) ── */}
            {activeTab === 'health' && <TyreHealthSection currentOdometer={lastOdometer} />}

            {/* ── Document Gallery (On Road Tab) ── */}
            {activeTab === 'on_road' && (
              <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                    DOCUMENT GALLERY
                  </Text>
                  <Text style={[styles.sectionHint, { color: colors.textSecondary }]}>
                    Tap cards to open
                  </Text>
                </View>

                <View style={styles.pairStack}>
                  {galleryPairs.map((pair, idx) => (
                    <View key={`gal-${idx}`} style={styles.pairRow}>
                      {pair.map((item) => (
                        <Pressable
                          key={item.key}
                          onPress={() => void openDocument(item.key as CarDocumentKey, item.title)}
                          style={({ pressed }) => [
                            styles.galleryCard,
                            {
                              backgroundColor: secondarySurfaceColor,
                              borderColor: `${item.accent}26`,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}
                        >
                          <View style={styles.galleryCardTop}>
                            <View style={[styles.galleryIconWrap, { backgroundColor: `${item.accent}1E` }]}>
                              <MaterialIcons name={item.icon} size={18} color={item.accent} />
                            </View>
                            <MaterialIcons name="open-in-new" size={14} color={colors.textSecondary} />
                          </View>
                          <Text style={[styles.galleryTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={[styles.gallerySubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        </Pressable>
                      ))}
                      {pair.length === 1 && <View style={styles.pairSpacer} />}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* ── Identity Hero & Specs Grid (Identity Tab) ── */}
            {activeTab === 'identity' && (
              <>
                <LinearGradient
                  colors={['#0F766E', '#0B4F4A', '#062F2D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.identityHero}
                >
                  <View style={styles.identityHeroTop}>
                    <View style={styles.identityPill}>
                      <Text style={styles.identityPillText}>{carSpec.fuelType.toUpperCase()}</Text>
                    </View>
                    <Pressable
                      onPress={() => void copyValue('Registration No', carSpec.registrationNumber)}
                      style={styles.identityCopyBtn}
                    >
                      <Text style={styles.identityRegText}>{carSpec.registrationNumber}</Text>
                      <MaterialIcons name="content-copy" size={14} color="#99F6E4" />
                    </Pressable>
                  </View>

                  <View style={styles.identityHeroBody}>
                    <Text style={styles.identityModel}>{carSpec.model}</Text>
                    <Text style={styles.identityVariant}>{carSpec.variant}</Text>
                  </View>

                  <View style={styles.identityHeroFooter}>
                    <View style={styles.identityMetaBadge}>
                      <MaterialIcons name="palette" size={13} color="#99F6E4" />
                      <Text style={styles.identityMetaText}>{carSpec.carColor}</Text>
                    </View>
                    <View style={styles.identityMetaBadge}>
                      <MaterialIcons name="calendar-today" size={12} color="#99F6E4" />
                      <Text style={styles.identityMetaText}>{carSpec.manufacturingYear}</Text>
                    </View>
                  </View>
                </LinearGradient>

                <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                    VEHICLE DETAILS
                  </Text>
                  <View style={styles.pairStack}>
                    {identityPairs.map((pair, rowIndex) => (
                      <View key={`id-${rowIndex}`} style={styles.pairRow}>
                        {pair.map((row) => (
                          <View
                            key={row.key}
                            style={[styles.nonEditableCell, { backgroundColor: secondarySurfaceColor }]}
                          >
                            <View style={styles.staticCellHead}>
                              <Text style={[styles.rowLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                                {row.label}
                              </Text>
                              {row.canCopy && (
                                <Pressable
                                  onPress={() => void copyValue(row.label, row.value)}
                                  hitSlop={8}
                                  style={styles.copyIconBtn}
                                >
                                  <MaterialIcons name="content-copy" size={14} color={tabAccent} />
                                </Pressable>
                              )}
                            </View>
                            <Text style={[styles.identityValue, { color: colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                              {row.value}
                            </Text>
                          </View>
                        ))}
                        {pair.length === 1 && <View style={styles.pairSpacer} />}
                      </View>
                    ))}
                  </View>
                </View>
              </>
            )}
          </KeyboardAwareScrollView>
        </Animated.View>
      </View>

      {selectedGalleryCard ? (
        <View style={styles.viewerOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedGalleryItem(null)} />
          <View style={[styles.viewerCard, { backgroundColor: colors.background }]}>
            <View style={styles.viewerHeader}>
              <View>
                <Text style={[styles.viewerTitle, { color: colors.textPrimary }]}>{selectedGalleryCard.title}</Text>
                <Text style={[styles.viewerSubtitle, { color: colors.textSecondary }]}>{selectedGalleryCard.subtitle}</Text>
              </View>
              <Pressable onPress={() => setSelectedGalleryItem(null)} style={[styles.iconBtn, { backgroundColor: secondarySurfaceColor, borderColor: colors.border }]}>
                <MaterialIcons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>
            <View style={[styles.viewerPreview, { backgroundColor: colors.card }]}>
              <View style={[styles.viewerBadge, { backgroundColor: selectedGalleryCard.accent }]}>
                <MaterialIcons name={selectedGalleryCard.icon} size={32} color="#FFFFFF" />
              </View>
              <Text style={[styles.viewerDocTitle, { color: colors.textPrimary }]}>{selectedGalleryCard.title}</Text>
              <Pressable
                onPress={() => void openDocument(selectedGalleryCard.key as CarDocumentKey, selectedGalleryCard.title)}
                style={({ pressed }) => [styles.openPdfBtn, { backgroundColor: selectedGalleryCard.accent, opacity: pressed ? 0.8 : 1 }]}
              >
                <MaterialIcons name="open-in-new" size={18} color="#FFFFFF" />
                <Text style={styles.openPdfBtnText}>OPEN DOCUMENT</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <AppAlertProvider priority={100} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheetAnchor: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '90%',
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 6,
    overflow: 'hidden',
  },
  sheetBgClip: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  sheetTopWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  handleWrap: { alignItems: 'center', paddingVertical: 8 },
  handle: { width: 42, height: 4.5, borderRadius: 3 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  headerLeft: { flex: 1, minWidth: 0, gap: 2 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.4, textTransform: 'uppercase' },
  regPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  regPillText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  title: { fontSize: 21, letterSpacing: -0.4, fontWeight: '900' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tabRow: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 5,
    flexDirection: 'row',
    gap: 5,
    marginBottom: 14,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 10,
  },
  tabButtonText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.1 },

  contentWrap: { gap: 12, paddingBottom: 24 },

  // Health quick summary strip
  healthSummaryRow: { flexDirection: 'row', gap: 8 },
  summaryPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 8,
  },
  summaryDot: { width: 7, height: 7, borderRadius: 4 },
  summaryText: { fontSize: 11.5, fontWeight: '800' },

  // Editable grid cards
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  gridCardHalf: { width: '48.3%' },
  gridCardFull: { width: '100%' },
  rowCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  compactHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactActionsRow: { flexDirection: 'row', gap: 6 },
  actionIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { gap: 4 },
  rowLabel: {
    fontSize: 10,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    fontWeight: '800',
  },
  rowValue: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  alignmentOdoCaption: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  statusDot: { width: 5.5, height: 5.5, borderRadius: 3 },
  statusPillText: { fontSize: 10.5, fontWeight: '800' },

  // Inline editor
  editCard: { padding: 12, borderRadius: 16, borderWidth: 1, gap: 12, marginTop: 4 },
  editorBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  editorHintText: { fontSize: 11, fontWeight: '700', flex: 1 },
  dateSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  dateLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  dateValue: { fontSize: 14.5, fontWeight: '800' },
  customDatePicker: { borderRadius: 14, padding: 10, gap: 8 },
  datePickerDoneBtn: { borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  datePickerDoneText: { fontSize: 13.5, fontWeight: '800' },
  attachDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  attachDocBtnText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4 },
  editorActions: { flexDirection: 'row', gap: 8 },
  pillActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  pillActionBtnText: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.6 },

  // FASTag & Annual Pass smart card
  fastagSmartCard: {
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  fastagCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fastagLogoBlock: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  fastagLogoImage: { width: 58, height: 18, resizeMode: 'contain' },
  contactlessBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fastagCardBottom: { marginTop: 22, position: 'relative' },
  fastagLabel: { color: '#94A3B8', fontSize: 9.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  fastagAmount: { fontSize: 36, fontWeight: '900', letterSpacing: -1, marginTop: 2, fontVariant: ['tabular-nums'] },
  fastagWatermark: { position: 'absolute', right: -12, bottom: -14, opacity: 0.06 },
  fastagPassSection: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    marginTop: 18,
    paddingTop: 14,
  },
  fastagPassRow: { flexDirection: 'row', alignItems: 'center' },
  passTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  passStatusChip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  passStatusChipText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 },
  passMetaRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  fastagPassCount: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  fastagPassMax: { color: '#94A3B8', fontSize: 15, fontWeight: '700' },
  fastagPassExpiry: { color: '#94A3B8', fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  fastagPassAlert: { color: '#FCA5A5' },
  passBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    marginTop: 4,
  },
  passBarFill: { height: '100%', borderRadius: 999 },

  // Shared section cards & 2-col pairs
  sectionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  sectionHint: { fontSize: 11, fontWeight: '600' },
  pairStack: { gap: 10 },
  pairRow: { flexDirection: 'row', gap: 10 },
  pairSpacer: { flex: 1 },

  galleryCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  galleryCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  galleryIconWrap: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  galleryTitle: { fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2, marginTop: 2 },
  gallerySubtitle: { fontSize: 11, fontWeight: '500' },

  // Identity tab hero & grid
  identityHero: {
    borderRadius: 24,
    padding: 20,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  identityHeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  identityPill: {
    backgroundColor: 'rgba(153,246,228,0.18)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  identityPillText: { color: '#CCFBF1', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  identityCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  identityRegText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  identityHeroBody: { gap: 3 },
  identityModel: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  identityVariant: { color: '#99F6E4', fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  identityHeroFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  identityMetaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  identityMetaText: { color: '#CCFBF1', fontSize: 11, fontWeight: '700' },
  nonEditableCell: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 11,
    gap: 5,
  },
  staticCellHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  copyIconBtn: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  identityValue: { fontSize: 13.5, fontWeight: '800', letterSpacing: -0.1 },

  // Viewer modal
  viewerOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: 'rgba(0,0,0,0.62)' },
  viewerCard: { borderRadius: 28, padding: 24, gap: 20 },
  viewerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  viewerTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  viewerSubtitle: { fontSize: 13, marginTop: 4 },
  viewerPreview: { borderRadius: 24, padding: 30, minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 16 },
  viewerBadge: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  viewerDocTitle: { fontSize: 20, fontWeight: '900' },
  openPdfBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 28, paddingVertical: 16, borderRadius: 999, marginTop: 12 },
  openPdfBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
});
