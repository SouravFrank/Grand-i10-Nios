import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

import { AppAlert } from '@/components/AppAlert';
import { OdometerDigitInput } from '@/components/OdometerDigitInput';
import { runSyncCycle } from '@/services/sync/syncEngine';
import { useAppStore } from '@/store/useAppStore';
import { useAppTheme } from '@/theme/useAppTheme';
import type { TyrePosition, TyreRecord } from '@/types/models';
import { dayjs } from '@/utils/day';
import {
  AVERAGE_TOTAL_TYRE_LIFE_KM,
  MIN_SAFE_TREAD_MM,
  NEW_TREAD_DEPTH_MM,
  NEW_TYRE_LIFE_KM,
  POSITION_LABELS,
  POSITION_ORDER,
  POSITION_SHORT,
  TYRE_SIZE,
  applyTyreInspectionUpdate,
  applyTyrePositionUpdate,
  buildTyrePositionAssignments,
  calcCurrentHealth,
  calcHealthFromTread,
  getTyreDisplayName,
  normalizeTyreSetup,
  sortTyresByCurrentPosition,
} from '@/utils/tyreHealth';

type EditActionType = 'change' | 'swap_stepney' | 'inspect';

const EDIT_ACTIONS: { key: EditActionType; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'change', label: 'New Tyre', icon: 'autorenew' },
  { key: 'swap_stepney', label: 'Swap Stepney', icon: 'swap-horiz' },
  { key: 'inspect', label: 'Re-inspect', icon: 'search' },
];

const ACTIVE_POSITIONS: TyrePosition[] = ['pf', 'df', 'pb', 'db'];
const HEALTH_ACCENT = '#10B981';

type Props = { currentOdometer: number };

type ComputedTyre = {
  record: TyreRecord;
  initialHealth: number;
  healthPercent: number;
  estimatedRemainingKm: number;
  currentTreadMm: number;
  tone: { color: string; bg: string; label: string };
};

function getHealthColor(percent: number): { color: string; bg: string; label: string } {
  if (percent >= 55) return { color: '#10B981', bg: 'rgba(16, 185, 129, 0.14)', label: 'Healthy' };
  if (percent >= 25) return { color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.14)', label: 'Moderate' };
  if (percent > 0) return { color: '#EF4444', bg: 'rgba(239, 68, 68, 0.14)', label: 'Replace' };
  return { color: '#6B7280', bg: 'rgba(107, 114, 128, 0.14)', label: 'Expired' };
}

function formatKm(km: number): string {
  if (km >= 1000) return `~${(km / 1000).toFixed(1)}k km`;
  return `~${km} km`;
}

function areAssignmentsEqual(
  left: Record<TyrePosition, TyrePosition>,
  right: Record<TyrePosition, TyrePosition>,
) {
  return POSITION_ORDER.every((position) => left[position] === right[position]);
}

function HealthRing({
  percent,
  color,
  trackColor,
  textColor,
  size = 48,
  strokeWidth = 4.5,
}: {
  percent: number;
  color: string;
  trackColor: string;
  textColor: string;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <View style={[styles.ringWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.ringText, { color: textColor }]}>{clamped}%</Text>
      </View>
    </View>
  );
}

/** Vertical top-down tyre icon with tread grooves & health-colored sidewall */
function TyreGlyph({
  color,
  isDark,
  active,
  orientation = 'vertical',
}: {
  color: string;
  isDark: boolean;
  active?: boolean;
  orientation?: 'vertical' | 'horizontal';
}) {
  const rubberFill = isDark ? '#1E293B' : '#263238';
  const grooveColor = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.28)';
  const isHoriz = orientation === 'horizontal';
  const w = isHoriz ? 40 : 20;
  const h = isHoriz ? 18 : 38;

  return (
    <View
      style={[
        styles.tyreGlyphWrap,
        {
          borderColor: active ? color : `${color}88`,
          backgroundColor: `${color}1A`,
          padding: 2,
          borderRadius: isHoriz ? 9 : 8,
        },
      ]}
    >
      <Svg width={w} height={h} viewBox={isHoriz ? '0 0 40 18' : '0 0 20 38'}>
        {isHoriz ? (
          <>
            <Rect x={1} y={1} width={38} height={16} rx={6} fill={rubberFill} stroke={color} strokeWidth={1.6} />
            <Line x1={9} y1={4} x2={9} y2={14} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={16} y1={4} x2={16} y2={14} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={24} y1={4} x2={24} y2={14} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={31} y1={4} x2={31} y2={14} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Rect x={1} y={1} width={18} height={36} rx={6} fill={rubberFill} stroke={color} strokeWidth={1.6} />
            <Line x1={4} y1={9} x2={16} y2={9} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={4} y1={16} x2={16} y2={16} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={4} y1={22} x2={16} y2={22} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
            <Line x1={4} y1={29} x2={16} y2={29} stroke={grooveColor} strokeWidth={1.5} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

/** Top-down Spark Green Pearl hatchback SVG with axle connectors */
function CarTopDownSvg({
  frontLeftColor,
  frontRightColor,
  rearLeftColor,
  rearRightColor,
  isDark,
}: {
  frontLeftColor: string;
  frontRightColor: string;
  rearLeftColor: string;
  rearRightColor: string;
  isDark: boolean;
}) {
  const glassFill = isDark ? '#0A1C1B' : '#13302E';
  const glassStroke = isDark ? 'rgba(153,246,228,0.22)' : 'rgba(255,255,255,0.35)';
  const axleColor = isDark ? 'rgba(148,163,184,0.38)' : 'rgba(15,23,42,0.25)';

  return (
    <Svg width={94} height={184} viewBox="0 0 94 184">
      <Defs>
        <SvgLinearGradient id="carBody" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#14B8A6" />
          <Stop offset="0.48" stopColor="#0F766E" />
          <Stop offset="1" stopColor="#063F3B" />
        </SvgLinearGradient>
        <SvgLinearGradient id="roofGloss" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="rgba(204,251,241,0.28)" />
          <Stop offset="1" stopColor="rgba(6,47,45,0.12)" />
        </SvgLinearGradient>
      </Defs>

      {/* Subtle centerline guide */}
      <Line
        x1={47}
        y1={4}
        x2={47}
        y2={180}
        stroke={isDark ? 'rgba(153,246,228,0.1)' : 'rgba(13,148,136,0.14)'}
        strokeWidth={1}
        strokeDasharray="4 4"
      />

      {/* Front & Rear Axle connectors reaching left/right tyre nodes */}
      <Line x1={0} y1={44} x2={47} y2={44} stroke={frontLeftColor} strokeWidth={2.5} strokeOpacity={0.65} />
      <Line x1={47} y1={44} x2={94} y2={44} stroke={frontRightColor} strokeWidth={2.5} strokeOpacity={0.65} />
      <Line x1={0} y1={138} x2={47} y2={138} stroke={rearLeftColor} strokeWidth={2.5} strokeOpacity={0.65} />
      <Line x1={47} y1={138} x2={94} y2={138} stroke={rearRightColor} strokeWidth={2.5} strokeOpacity={0.65} />
      <Circle cx={47} cy={44} r={3} fill={axleColor} />
      <Circle cx={47} cy={138} r={3} fill={axleColor} />

      {/* Side mirrors */}
      <Path d="M16 58 L7 62 Q5 64 7 66 L16 65 Z" fill="#0F766E" />
      <Path d="M78 58 L87 62 Q89 64 87 66 L78 65 Z" fill="#0F766E" />

      {/* Soft ground shadow */}
      <Rect x={14} y={14} width={66} height={160} rx={26} fill="rgba(0,0,0,0.22)" />

      {/* Main hatchback chassis */}
      <Path
        d="M27 12 Q47 6 67 12 Q78 18 79 34 L79 148 Q78 166 64 170 Q47 173 30 170 Q16 166 15 148 L15 34 Q16 18 27 12 Z"
        fill="url(#carBody)"
        stroke="rgba(153,246,228,0.45)"
        strokeWidth={1.2}
      />

      {/* Headlights */}
      <Path d="M21 20 Q26 14 33 15 L31 20 Z" fill="#E0F2FE" opacity={0.92} />
      <Path d="M73 20 Q68 14 61 15 L63 20 Z" fill="#E0F2FE" opacity={0.92} />

      {/* Hood crease lines */}
      <Line x1={32} y1={22} x2={29} y2={48} stroke="rgba(204,251,241,0.22)" strokeWidth={1} />
      <Line x1={62} y1={22} x2={65} y2={48} stroke="rgba(204,251,241,0.22)" strokeWidth={1} />

      {/* Front windshield */}
      <Path
        d="M22 52 Q47 45 72 52 L67 74 Q47 70 27 74 Z"
        fill={glassFill}
        stroke={glassStroke}
        strokeWidth={1}
      />

      {/* Roof panel */}
      <Rect
        x={25}
        y={74}
        width={44}
        height={60}
        rx={10}
        fill="url(#roofGloss)"
        stroke="rgba(204,251,241,0.24)"
        strokeWidth={0.9}
      />

      {/* Subtle roof accent */}
      <Path d="M31 82 Q47 79 63 82" stroke="rgba(255,255,255,0.22)" strokeWidth={1.2} fill="none" strokeLinecap="round" />

      {/* Rear glass */}
      <Path
        d="M27 134 Q47 138 67 134 L70 152 Q47 156 24 152 Z"
        fill={glassFill}
        stroke={glassStroke}
        strokeWidth={1}
      />

      {/* Side windows */}
      <G opacity={0.85}>
        <Path d="M19 60 L24 74 L24 132 L19 144 Q18 102 19 60 Z" fill={glassFill} />
        <Path d="M75 60 L70 74 L70 132 L75 144 Q76 102 75 60 Z" fill={glassFill} />
      </G>

      {/* Tail lights */}
      <Path d="M21 163 Q26 168 35 168 L34 164 Z" fill="#EF4444" opacity={0.92} />
      <Path d="M73 163 Q68 168 59 168 L60 164 Z" fill="#EF4444" opacity={0.92} />
    </Svg>
  );
}

export function TyreHealthSection({ currentOdometer }: Props) {
  const { colors, isDark } = useAppTheme();

  const secondarySurfaceColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';
  const deepSurfaceColor = isDark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.03)';
  const trackColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.09)';

  const tyreSetup = useAppStore((state) => state.carSpec.tyreSetup);
  const updateTyreSetup = useAppStore((state) => state.updateTyreSetup);
  const addEntryOfflineFirst = useAppStore((state) => state.addEntryOfflineFirst);
  const currentUser = useAppStore((state) => state.currentUser);

  const tyres = useMemo(
    () => sortTyresByCurrentPosition(normalizeTyreSetup(tyreSetup)),
    [tyreSetup],
  );
  const currentAssignments = useMemo(() => buildTyrePositionAssignments(tyres), [tyres]);

  const computedTyres = useMemo<ComputedTyre[]>(() => {
    return tyres.map((record) => {
      const initialHealth = record.isNew ? 100 : calcHealthFromTread(record.treadDepthAtInspection);
      const current = calcCurrentHealth(record, currentOdometer);
      return {
        record,
        initialHealth,
        healthPercent: current.healthPercent,
        estimatedRemainingKm: current.estimatedRemainingKm,
        currentTreadMm: current.currentTreadMm,
        tone: getHealthColor(current.healthPercent),
      };
    });
  }, [currentOdometer, tyres]);

  const byPosition = useMemo(() => {
    const map = {} as Record<TyrePosition, ComputedTyre>;
    for (const item of computedTyres) {
      map[item.record.currentPosition] = item;
    }
    return map;
  }, [computedTyres]);

  const summary = useMemo(() => {
    const active = ACTIVE_POSITIONS.map((pos) => byPosition[pos]).filter(Boolean);
    if (active.length === 0) {
      return { avgHealth: 0, avgRemainingKm: 0, weakest: null as ComputedTyre | null, healthiest: null as ComputedTyre | null, tip: null as { tone: string; bg: string; text: string } | null };
    }
    const avgHealth = Math.round(active.reduce((sum, item) => sum + item.healthPercent, 0) / active.length);
    const avgRemainingKm = Math.round(active.reduce((sum, item) => sum + item.estimatedRemainingKm, 0) / active.length);
    const sorted = [...active].sort((a, b) => a.healthPercent - b.healthPercent);
    const weakest = sorted[0];
    const healthiest = sorted[sorted.length - 1];
    const spread = healthiest.healthPercent - weakest.healthPercent;
    const spare = byPosition.s;

    let tip: { tone: string; bg: string; text: string };
    if (weakest.healthPercent < 25) {
      tip = {
        tone: '#EF4444',
        bg: 'rgba(239,68,68,0.12)',
        text: `${POSITION_LABELS[weakest.record.currentPosition]} is at ${weakest.healthPercent}% — plan replacement soon.`,
      };
    } else if (spare && spare.healthPercent - weakest.healthPercent >= 18) {
      tip = {
        tone: '#F59E0B',
        bg: 'rgba(245,158,11,0.12)',
        text: `Spare is ${spare.healthPercent - weakest.healthPercent}% healthier than ${POSITION_SHORT[weakest.record.currentPosition]} — consider swapping.`,
      };
    } else if (spread >= 15) {
      tip = {
        tone: '#F59E0B',
        bg: 'rgba(245,158,11,0.12)',
        text: `${spread}% wear spread (${POSITION_SHORT[weakest.record.currentPosition]} vs ${POSITION_SHORT[healthiest.record.currentPosition]}) — consider tyre rotation.`,
      };
    } else {
      tip = {
        tone: HEALTH_ACCENT,
        bg: 'rgba(16,185,129,0.12)',
        text: 'Balanced wear across all 4 active tyres.',
      };
    }

    return { avgHealth, avgRemainingKm, weakest, healthiest, tip };
  }, [byPosition]);

  const [editingTyre, setEditingTyre] = useState<TyrePosition | null>(null);
  const [editAction, setEditAction] = useState<EditActionType | null>(null);
  const [draftOdometer, setDraftOdometer] = useState('');
  const [draftTreadDepth, setDraftTreadDepth] = useState('');
  const [isPositionEditorOpen, setIsPositionEditorOpen] = useState(false);
  const [draftAssignments, setDraftAssignments] =
    useState<Record<TyrePosition, TyrePosition>>(currentAssignments);
  const [draftPositionOdometer, setDraftPositionOdometer] = useState(String(currentOdometer));

  const editingTyreRecord = useMemo(
    () => tyres.find((tyre) => tyre.id === editingTyre) ?? null,
    [editingTyre, tyres],
  );
  const editingTyrePosition = editingTyreRecord?.currentPosition ?? 's';

  useEffect(() => {
    if (!isPositionEditorOpen) {
      setDraftAssignments(currentAssignments);
      setDraftPositionOdometer(String(currentOdometer));
    }
  }, [currentAssignments, currentOdometer, isPositionEditorOpen]);

  const beginEdit = useCallback(
    (tyreId: TyrePosition) => {
      if (editingTyre === tyreId) {
        setEditingTyre(null);
        setEditAction(null);
        setDraftOdometer('');
        setDraftTreadDepth('');
        return;
      }
      setIsPositionEditorOpen(false);
      setEditingTyre(tyreId);
      setEditAction(null);
      setDraftOdometer(String(currentOdometer));
      setDraftTreadDepth('');
    },
    [currentOdometer, editingTyre],
  );

  const cancelEdit = useCallback(() => {
    setEditingTyre(null);
    setEditAction(null);
    setDraftOdometer('');
    setDraftTreadDepth('');
  }, []);

  const filteredEditActions = useMemo(() => {
    if (!editingTyreRecord) return EDIT_ACTIONS;
    if (editingTyreRecord.currentPosition === 's') {
      return EDIT_ACTIONS.filter((action) => action.key !== 'swap_stepney');
    }
    return EDIT_ACTIONS;
  }, [editingTyreRecord]);

  const persistTyreSetup = useCallback(
    (nextTyreSetup: TyreRecord[]) => {
      updateTyreSetup(nextTyreSetup);
      void runSyncCycle();
    },
    [updateTyreSetup],
  );

  const addTyreHistoryEntry = useCallback(
    async (
      action: 'new_tyre' | 'swap_stepney' | 'inspect',
      position: TyrePosition,
      odometer: number,
      details?: { treadDepth?: number; isNew?: boolean },
    ) => {
      if (!currentUser) return;
      const positionLabel = POSITION_LABELS[position];
      const actionLabels: Record<string, string> = {
        new_tyre: `New tyre installed at ${positionLabel}`,
        swap_stepney: `Stepney swapped to ${positionLabel}`,
        inspect: `Tyre inspected at ${positionLabel}`,
      };
      const specUpdateDetails = [];
      if (details?.treadDepth !== undefined) {
        specUpdateDetails.push({
          field: 'treadDepth',
          label: 'Tread Depth',
          previousValue: '-',
          nextValue: `${details.treadDepth} mm`,
        });
      }
      if (details?.isNew) {
        specUpdateDetails.push({
          field: 'tyreCondition',
          label: 'Condition',
          previousValue: '-',
          nextValue: 'New Tyre',
        });
      }
      try {
        await addEntryOfflineFirst({
          type: 'spec_update',
          userId: currentUser.id,
          userName: currentUser.name,
          odometer,
          cost: undefined,
          specUpdatedFields: ['tyreSetup'],
          specUpdateDetails,
          expenseTitle: actionLabels[action],
        });
        void runSyncCycle();
      } catch {
        // Silent fail - tyre setup is already saved locally
      }
    },
    [addEntryOfflineFirst, currentUser],
  );

  const saveEdit = useCallback(() => {
    if (!editingTyreRecord || !editAction) return;
    const parsedOdometer = Number(draftOdometer);
    if (!Number.isFinite(parsedOdometer) || parsedOdometer <= 0) {
      AppAlert.alert('Invalid odometer', 'Enter a valid odometer reading.');
      return;
    }
    const eventDate = dayjs().format('YYYY-MM-DD');

    if (editAction === 'change') {
      persistTyreSetup(
        applyTyreInspectionUpdate(tyres, editingTyreRecord.id, {
          odometer: parsedOdometer,
          inspectionDate: eventDate,
          treadDepthAtInspection: NEW_TREAD_DEPTH_MM,
          isNew: true,
        }),
      );
      void addTyreHistoryEntry('new_tyre', editingTyreRecord.currentPosition, parsedOdometer, {
        isNew: true,
      });
      cancelEdit();
      return;
    }

    if (editAction === 'swap_stepney') {
      if (editingTyreRecord.currentPosition === 's') return;
      const nextAssignments = {
        ...currentAssignments,
        [editingTyreRecord.currentPosition]: currentAssignments.s,
        s: currentAssignments[editingTyreRecord.currentPosition],
      };
      persistTyreSetup(applyTyrePositionUpdate(tyres, nextAssignments, parsedOdometer));
      void addTyreHistoryEntry('swap_stepney', editingTyreRecord.currentPosition, parsedOdometer);
      cancelEdit();
      return;
    }

    const parsedTread = Number(draftTreadDepth);
    if (
      !Number.isFinite(parsedTread) ||
      parsedTread < MIN_SAFE_TREAD_MM ||
      parsedTread > NEW_TREAD_DEPTH_MM
    ) {
      AppAlert.alert(
        'Invalid tread depth',
        `Tread depth must be between ${MIN_SAFE_TREAD_MM} and ${NEW_TREAD_DEPTH_MM} mm.`,
      );
      return;
    }

    persistTyreSetup(
      applyTyreInspectionUpdate(tyres, editingTyreRecord.id, {
        odometer: parsedOdometer,
        inspectionDate: eventDate,
        treadDepthAtInspection: parsedTread,
        isNew: false,
      }),
    );
    void addTyreHistoryEntry('inspect', editingTyreRecord.currentPosition, parsedOdometer, {
      treadDepth: parsedTread,
    });
    cancelEdit();
  }, [
    addTyreHistoryEntry,
    cancelEdit,
    currentAssignments,
    draftOdometer,
    draftTreadDepth,
    editAction,
    editingTyreRecord,
    persistTyreSetup,
    tyres,
  ]);

  const openPositionEditor = () => {
    cancelEdit();
    setDraftAssignments(currentAssignments);
    setDraftPositionOdometer(String(currentOdometer));
    setIsPositionEditorOpen(true);
  };

  const cancelPositionEditor = () => {
    setDraftAssignments(currentAssignments);
    setDraftPositionOdometer(String(currentOdometer));
    setIsPositionEditorOpen(false);
  };

  const assignTyreToPosition = (position: TyrePosition, tyreId: TyrePosition) => {
    setDraftAssignments((previous) => {
      if (previous[position] === tyreId) return previous;
      const swappedPosition = POSITION_ORDER.find((candidate) => previous[candidate] === tyreId);
      if (!swappedPosition) return previous;
      return {
        ...previous,
        [swappedPosition]: previous[position],
        [position]: tyreId,
      };
    });
  };

  const savePositionEditor = () => {
    const parsedOdometer = Number(draftPositionOdometer);
    if (!Number.isFinite(parsedOdometer) || parsedOdometer <= 0) {
      AppAlert.alert('Invalid odometer', 'Enter a valid odometer reading.');
      return;
    }
    if (areAssignmentsEqual(currentAssignments, draftAssignments)) {
      cancelPositionEditor();
      return;
    }
    persistTyreSetup(applyTyrePositionUpdate(tyres, draftAssignments, parsedOdometer));
    const changedPositions = POSITION_ORDER.filter(
      (pos) => currentAssignments[pos] !== draftAssignments[pos],
    );
    if (changedPositions.length > 0 && currentUser) {
      const positionChanges = changedPositions.map((pos) => {
        const oldTyre = getTyreDisplayName(currentAssignments[pos]);
        const newTyre = getTyreDisplayName(draftAssignments[pos]);
        return `${POSITION_LABELS[pos]}: ${oldTyre} → ${newTyre}`;
      });
      void addEntryOfflineFirst({
        type: 'spec_update',
        userId: currentUser.id,
        userName: currentUser.name,
        odometer: parsedOdometer,
        cost: undefined,
        specUpdatedFields: ['tyreSetup'],
        specUpdateDetails: positionChanges.map((change) => ({
          field: 'position',
          label: change,
          previousValue: '-',
          nextValue: '-',
        })),
        expenseTitle: `Tyre positions updated (${changedPositions.length} change${changedPositions.length > 1 ? 's' : ''})`,
      })
        .then(() => runSyncCycle())
        .catch(() => {
          /* Silent fail */
        });
    }
    setIsPositionEditorOpen(false);
  };

  const renderDiagramTyreNode = (position: TyrePosition, side: 'left' | 'right') => {
    const item = byPosition[position];
    if (!item) return null;
    const isSelected = editingTyre === item.record.id;
    const isLeft = side === 'left';

    return (
      <Pressable
        onPress={() => beginEdit(item.record.id)}
        style={({ pressed }) => [
          styles.nodeCard,
          {
            backgroundColor: isSelected ? item.tone.bg : colors.card,
            borderColor: isSelected ? item.tone.color : `${item.tone.color}40`,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <View style={[styles.nodeTopRow, isLeft ? styles.nodeAlignStart : styles.nodeAlignEnd]}>
          <View style={[styles.nodePosBadge, { backgroundColor: item.tone.bg }]}>
            <Text style={[styles.nodePosText, { color: item.tone.color }]}>
              {POSITION_SHORT[position]}
            </Text>
          </View>
          <Text style={[styles.nodePercent, { color: item.tone.color }]}>
            {item.healthPercent}%
          </Text>
        </View>

        <View style={[styles.nodeBarTrack, { backgroundColor: trackColor }]}>
          <View
            style={[
              styles.nodeBarFill,
              {
                width: `${Math.max(4, item.healthPercent)}%`,
                backgroundColor: item.tone.color,
              },
            ]}
          />
        </View>

        <View style={[styles.nodeMetaRow, isLeft ? styles.nodeAlignStart : styles.nodeAlignEnd]}>
          <Text style={[styles.nodeTread, { color: colors.textPrimary }]}>
            {item.currentTreadMm.toFixed(1)} mm
          </Text>
          <Text style={[styles.nodeKm, { color: colors.textSecondary }]} numberOfLines={1}>
            {formatKm(item.estimatedRemainingKm)}
          </Text>
        </View>

        <Text
          style={[
            styles.nodeTyreTag,
            { color: colors.textSecondary, textAlign: isLeft ? 'left' : 'right' },
          ]}
          numberOfLines={1}
        >
          {getTyreDisplayName(item.record.id)}
        </Text>
      </Pressable>
    );
  };

  const avgTone = getHealthColor(summary.avgHealth);
  const spareItem = byPosition.s;
  const frontLeftColor = byPosition.pf?.tone.color ?? HEALTH_ACCENT;
  const frontRightColor = byPosition.df?.tone.color ?? HEALTH_ACCENT;
  const rearLeftColor = byPosition.pb?.tone.color ?? HEALTH_ACCENT;
  const rearRightColor = byPosition.db?.tone.color ?? HEALTH_ACCENT;

  return (
    <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={[styles.iconWrap, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <MaterialCommunityIcons name="tire" size={22} color={HEALTH_ACCENT} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.headerMetaRow}>
              <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                Tyre Life Analysis
              </Text>
              <Pressable
                onPress={openPositionEditor}
                style={({ pressed }) => [
                  styles.manageButton,
                  {
                    backgroundColor: isPositionEditorOpen ? HEALTH_ACCENT : secondarySurfaceColor,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <MaterialIcons
                  name="tune"
                  size={14}
                  color={isPositionEditorOpen ? '#FFFFFF' : colors.textPrimary}
                />
                <Text
                  style={[
                    styles.manageButtonText,
                    { color: isPositionEditorOpen ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  Rotate
                </Text>
              </Pressable>
            </View>
            <View style={styles.subMetaRow}>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                {TYRE_SIZE} · Tap any tyre to update
              </Text>
            </View>
          </View>
        </View>

        {/* 3-metric overview strip */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, { backgroundColor: deepSurfaceColor, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>AVG HEALTH</Text>
            <Text style={[styles.kpiValue, { color: avgTone.color }]}>{summary.avgHealth}%</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: deepSurfaceColor, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>LOWEST</Text>
            <Text
              style={[
                styles.kpiValue,
                { color: summary.weakest?.tone.color ?? colors.textPrimary },
              ]}
              numberOfLines={1}
            >
              {summary.weakest
                ? `${summary.weakest.healthPercent}% ${POSITION_SHORT[summary.weakest.record.currentPosition]}`
                : '—'}
            </Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: deepSurfaceColor, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>AVG LEFT</Text>
            <Text style={[styles.kpiValue, { color: colors.textPrimary }]} numberOfLines={1}>
              {formatKm(summary.avgRemainingKm)}
            </Text>
          </View>
        </View>
      </View>

      {/* Interactive Top-Down Car & Tyre Map */}
      <LinearGradient
        colors={
          isDark
            ? ['rgba(13,148,136,0.16)', 'rgba(15,23,42,0.5)', 'rgba(13,148,136,0.08)']
            : ['rgba(13,148,136,0.10)', 'rgba(241,245,249,0.85)', 'rgba(13,148,136,0.06)']
        }
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.chassisBay, { borderColor: colors.border }]}
      >
        {/* Front direction marker */}
        <View style={styles.directionRow}>
          <Text style={[styles.sideHint, { color: colors.textSecondary }]}>LEFT</Text>
          <View style={[styles.frontPill, { backgroundColor: isDark ? 'rgba(153,246,228,0.12)' : 'rgba(13,148,136,0.12)' }]}>
            <MaterialCommunityIcons name="arrow-up" size={11} color="#0D9488" />
            <Text style={styles.frontPillText}>FRONT</Text>
          </View>
          <Text style={[styles.sideHint, { color: colors.textSecondary }]}>RIGHT</Text>
        </View>

        {/* Left Tyres | Top-Down Car SVG | Right Tyres */}
        <View style={styles.diagramRow}>
          {/* Left column (Passenger side) */}
          <View style={styles.sideCol}>
            {renderDiagramTyreNode('pf', 'left')}
            {renderDiagramTyreNode('pb', 'left')}
          </View>

          {/* Center column: Tyre glyphs flanking top-down car */}
          <View style={styles.carCenterStage}>
            <View style={styles.tyreGlyphCol}>
              <Pressable onPress={() => byPosition.pf && beginEdit(byPosition.pf.record.id)}>
                <TyreGlyph
                  color={frontLeftColor}
                  isDark={isDark}
                  active={editingTyre === byPosition.pf?.record.id}
                />
              </Pressable>
              <Pressable onPress={() => byPosition.pb && beginEdit(byPosition.pb.record.id)}>
                <TyreGlyph
                  color={rearLeftColor}
                  isDark={isDark}
                  active={editingTyre === byPosition.pb?.record.id}
                />
              </Pressable>
            </View>

            <CarTopDownSvg
              frontLeftColor={frontLeftColor}
              frontRightColor={frontRightColor}
              rearLeftColor={rearLeftColor}
              rearRightColor={rearRightColor}
              isDark={isDark}
            />

            <View style={styles.tyreGlyphCol}>
              <Pressable onPress={() => byPosition.df && beginEdit(byPosition.df.record.id)}>
                <TyreGlyph
                  color={frontRightColor}
                  isDark={isDark}
                  active={editingTyre === byPosition.df?.record.id}
                />
              </Pressable>
              <Pressable onPress={() => byPosition.db && beginEdit(byPosition.db.record.id)}>
                <TyreGlyph
                  color={rearRightColor}
                  isDark={isDark}
                  active={editingTyre === byPosition.db?.record.id}
                />
              </Pressable>
            </View>
          </View>

          {/* Right column (Driver side) */}
          <View style={styles.sideCol}>
            {renderDiagramTyreNode('df', 'right')}
            {renderDiagramTyreNode('db', 'right')}
          </View>
        </View>

        {/* Rear direction label */}
        <Text style={[styles.rearLabel, { color: colors.textSecondary }]}>REAR</Text>

        {/* Stepney / Spare Tyre Dock */}
        {spareItem && (
          <Pressable
            onPress={() => beginEdit(spareItem.record.id)}
            style={({ pressed }) => [
              styles.spareDock,
              {
                backgroundColor:
                  editingTyre === spareItem.record.id ? spareItem.tone.bg : colors.card,
                borderColor:
                  editingTyre === spareItem.record.id
                    ? spareItem.tone.color
                    : `${spareItem.tone.color}44`,
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <TyreGlyph
              color={spareItem.tone.color}
              isDark={isDark}
              active={editingTyre === spareItem.record.id}
              orientation="horizontal"
            />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={styles.spareTitleRow}>
                <Text style={[styles.spareTitle, { color: colors.textPrimary }]}>
                  Stepney (Spare)
                </Text>
                <View style={[styles.pausedBadge, { backgroundColor: secondarySurfaceColor }]}>
                  <MaterialIcons name="pause-circle-outline" size={11} color={colors.textSecondary} />
                  <Text style={[styles.pausedBadgeText, { color: colors.textSecondary }]}>
                    WEAR PAUSED
                  </Text>
                </View>
              </View>
              <Text style={[styles.spareSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                {getTyreDisplayName(spareItem.record.id)} · {spareItem.currentTreadMm.toFixed(1)} mm ·{' '}
                {formatKm(spareItem.estimatedRemainingKm)}
              </Text>
            </View>
            <Text style={[styles.sparePercent, { color: spareItem.tone.color }]}>
              {spareItem.healthPercent}%
            </Text>
          </Pressable>
        )}
      </LinearGradient>

      {/* Rotation / Wear Insight Banner */}
      {summary.tip && (
        <View style={[styles.tipBanner, { backgroundColor: summary.tip.bg }]}>
          <MaterialIcons
            name={summary.tip.tone === HEALTH_ACCENT ? 'verified-user' : 'lightbulb-outline'}
            size={16}
            color={summary.tip.tone}
          />
          <Text style={[styles.tipText, { color: summary.tip.tone }]}>{summary.tip.text}</Text>
        </View>
      )}

      {/* Position Rotation Manager */}
      {isPositionEditorOpen && (
        <View style={[styles.positionEditor, { backgroundColor: deepSurfaceColor, borderColor: colors.border }]}>
          <View style={[styles.hintBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="info-outline" size={16} color={HEALTH_ACCENT} />
            <Text style={[styles.hintText, { color: colors.textSecondary }]}>
              Assign each mounted tyre below. Selecting a tyre auto-swaps it so positions stay unique.
            </Text>
          </View>

          {POSITION_ORDER.map((position) => (
            <View
              key={position}
              style={[styles.positionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={styles.positionCardHead}>
                <View>
                  <Text style={[styles.positionCardTitle, { color: colors.textPrimary }]}>
                    {POSITION_LABELS[position]}
                  </Text>
                  <Text style={[styles.positionCardSubtitle, { color: colors.textSecondary }]}>
                    {position === 's' ? 'Standby / spare bay' : 'Active on-road'}
                  </Text>
                </View>
                <View style={[styles.positionBadge, { backgroundColor: secondarySurfaceColor }]}>
                  <Text style={[styles.positionBadgeText, { color: colors.textPrimary }]}>
                    {getTyreDisplayName(draftAssignments[position])}
                  </Text>
                </View>
              </View>

              <View style={styles.assignmentChipRow}>
                {POSITION_ORDER.map((tyreId) => {
                  const active = draftAssignments[position] === tyreId;
                  return (
                    <Pressable
                      key={`${position}-${tyreId}`}
                      onPress={() => assignTyreToPosition(position, tyreId)}
                      style={[
                        styles.assignmentChip,
                        { backgroundColor: active ? HEALTH_ACCENT : secondarySurfaceColor },
                      ]}
                    >
                      <Text
                        style={[
                          styles.assignmentChipText,
                          { color: active ? '#FFFFFF' : colors.textPrimary },
                        ]}
                      >
                        {POSITION_SHORT[tyreId]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <OdometerDigitInput
            label="Odometer at Swap (km)"
            value={draftPositionOdometer}
            onChangeText={setDraftPositionOdometer}
          />

          <View style={styles.editorActions}>
            <Pressable
              onPress={cancelPositionEditor}
              style={({ pressed }) => [
                styles.pillActionBtn,
                { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <Text style={[styles.pillActionBtnText, { color: colors.textSecondary }]}>CANCEL</Text>
            </Pressable>
            <Pressable
              onPress={savePositionEditor}
              style={({ pressed }) => [
                styles.pillActionBtn,
                { backgroundColor: HEALTH_ACCENT, borderColor: HEALTH_ACCENT, opacity: pressed ? 0.82 : 1 },
              ]}
            >
              <MaterialIcons name="check" size={16} color="#FFFFFF" />
              <Text style={[styles.pillActionBtnText, { color: '#FFFFFF' }]}>SAVE SETUP</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Detailed Wear Cards */}
      <View style={styles.analyticsList}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          DETAILED WEAR ANALYSIS
        </Text>

        {computedTyres.map((item) => {
          const { record: tyre, initialHealth, healthPercent, estimatedRemainingKm, currentTreadMm, tone } = item;
          const isEditing = editingTyre === tyre.id;
          const initialTone = getHealthColor(initialHealth);
          const treadRatio = Math.max(
            0,
            Math.min(1, (currentTreadMm - MIN_SAFE_TREAD_MM) / (NEW_TREAD_DEPTH_MM - MIN_SAFE_TREAD_MM)),
          );

          return (
            <View
              key={tyre.id}
              style={[
                styles.detailCard,
                {
                  backgroundColor: isEditing ? deepSurfaceColor : colors.background,
                  borderColor: isEditing ? tone.color : colors.border,
                },
              ]}
            >
              <View style={styles.cardTopRow}>
                <HealthRing
                  percent={healthPercent}
                  color={tone.color}
                  trackColor={trackColor}
                  textColor={colors.textPrimary}
                />

                <View style={styles.cardNameBlock}>
                  <View style={styles.locRow}>
                    <Text style={[styles.locName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {POSITION_LABELS[tyre.currentPosition]}
                    </Text>
                    <View style={[styles.toneChip, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.toneChipText, { color: tone.color }]}>{tone.label}</Text>
                    </View>
                  </View>
                  <Text style={[styles.treadLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                    {getTyreDisplayName(tyre.id)}
                    {tyre.movedFromPosition && tyre.movedFromPosition !== tyre.currentPosition
                      ? ` · From ${POSITION_SHORT[tyre.movedFromPosition]}`
                      : ''}
                    {' · '}
                    {formatKm(estimatedRemainingKm)}
                  </Text>

                  {/* Tread depth bar */}
                  <View style={styles.treadBarRow}>
                    <Text style={[styles.treadLimit, { color: colors.textSecondary }]}>
                      {MIN_SAFE_TREAD_MM.toFixed(1)}
                    </Text>
                    <View style={[styles.treadBarTrack, { backgroundColor: trackColor }]}>
                      <View
                        style={[
                          styles.treadBarFill,
                          { width: `${Math.max(4, treadRatio * 100)}%`, backgroundColor: tone.color },
                        ]}
                      />
                    </View>
                    <Text style={[styles.treadCurrent, { color: colors.textPrimary }]}>
                      {currentTreadMm.toFixed(1)} mm
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => beginEdit(tyre.id)}
                  style={[
                    styles.editBtn,
                    { backgroundColor: isEditing ? tone.color : secondarySurfaceColor },
                  ]}
                >
                  <MaterialIcons
                    name={isEditing ? 'expand-less' : 'edit'}
                    size={16}
                    color={isEditing ? '#FFFFFF' : colors.textPrimary}
                  />
                </Pressable>
              </View>

              {/* Inline Action & Edit Panel */}
              {isEditing && (
                <View style={[styles.editCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.dropSummaryRow}>
                    <Text style={[styles.editSectionTitle, { color: colors.textSecondary }]}>
                      WEAR DROP
                    </Text>
                    <View style={styles.healthProgression}>
                      <Text style={[styles.progressionText, { color: initialTone.color }]}>
                        {initialHealth}%
                      </Text>
                      <MaterialIcons name="arrow-forward" size={14} color={colors.textSecondary} />
                      <Text style={[styles.progressionTextBold, { color: tone.color }]}>
                        {healthPercent}%
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.editSectionTitle, { color: colors.textSecondary }]}>
                    WHAT DID YOU DO?
                  </Text>
                  <View style={styles.actionRow}>
                    {filteredEditActions.map((action) => {
                      const isActive = editAction === action.key;
                      return (
                        <Pressable
                          key={action.key}
                          onPress={() => setEditAction(action.key)}
                          style={[
                            styles.actionChip,
                            {
                              backgroundColor: isActive ? tone.color : secondarySurfaceColor,
                            },
                          ]}
                        >
                          <MaterialIcons
                            name={action.icon}
                            size={15}
                            color={isActive ? '#FFFFFF' : colors.textPrimary}
                          />
                          <Text
                            style={[
                              styles.actionChipText,
                              { color: isActive ? '#FFFFFF' : colors.textPrimary },
                            ]}
                          >
                            {action.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {editAction && (
                    <>
                      <View style={[styles.hintBox, { backgroundColor: secondarySurfaceColor, borderColor: 'transparent' }]}>
                        <MaterialIcons name="info-outline" size={15} color={colors.textSecondary} />
                        <Text style={[styles.hintText, { color: colors.textSecondary }]}>
                          {editAction === 'change'
                            ? `Replace tyre at ${POSITION_LABELS[editingTyrePosition]} with a brand-new tyre (${NEW_TREAD_DEPTH_MM.toFixed(1)} mm).`
                            : editAction === 'swap_stepney'
                              ? `Swap spare into ${POSITION_LABELS[editingTyrePosition]}.`
                              : 'Capture a fresh tread depth reading in mm.'}
                        </Text>
                      </View>

                      {editAction === 'inspect' && (
                        <View style={styles.treadInputWrap}>
                          <Text style={[styles.editSectionTitle, { color: colors.textSecondary }]}>
                            TREAD DEPTH (MM)
                          </Text>
                          <View style={[styles.treadInput, { backgroundColor: secondarySurfaceColor }]}>
                            <Pressable
                              style={[styles.treadStepBtn, { backgroundColor: colors.card }]}
                              onPress={() =>
                                setDraftTreadDepth(
                                  String(
                                    Math.max(
                                      MIN_SAFE_TREAD_MM,
                                      Math.round(((Number(draftTreadDepth) || MIN_SAFE_TREAD_MM) - 0.1) * 10) / 10,
                                    ),
                                  ),
                                )
                              }
                            >
                              <MaterialIcons name="remove" size={18} color={colors.textPrimary} />
                            </Pressable>
                            <Text style={[styles.treadValueText, { color: colors.textPrimary }]}>
                              {draftTreadDepth ? `${draftTreadDepth} mm` : '—'}
                            </Text>
                            <Pressable
                              style={[styles.treadStepBtn, { backgroundColor: colors.card }]}
                              onPress={() =>
                                setDraftTreadDepth(
                                  String(
                                    Math.min(
                                      NEW_TREAD_DEPTH_MM,
                                      Math.round(((Number(draftTreadDepth) || MIN_SAFE_TREAD_MM) + 0.1) * 10) / 10,
                                    ),
                                  ),
                                )
                              }
                            >
                              <MaterialIcons name="add" size={18} color={colors.textPrimary} />
                            </Pressable>
                          </View>
                        </View>
                      )}

                      <OdometerDigitInput
                        label="Odometer at Update (km)"
                        value={draftOdometer}
                        onChangeText={setDraftOdometer}
                      />

                      <View style={styles.editorActions}>
                        <Pressable
                          onPress={cancelEdit}
                          style={({ pressed }) => [
                            styles.pillActionBtn,
                            { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.72 : 1 },
                          ]}
                        >
                          <Text style={[styles.pillActionBtnText, { color: colors.textSecondary }]}>
                            CANCEL
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={saveEdit}
                          style={({ pressed }) => [
                            styles.pillActionBtn,
                            { backgroundColor: tone.color, borderColor: tone.color, opacity: pressed ? 0.82 : 1 },
                          ]}
                        >
                          <MaterialIcons name="check" size={16} color="#FFFFFF" />
                          <Text style={[styles.pillActionBtnText, { color: '#FFFFFF' }]}>SAVE</Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendRow}>
          {[
            { label: 'Healthy', color: '#10B981' },
            { label: 'Moderate', color: '#F59E0B' },
            { label: 'Replace', color: '#EF4444' },
          ].map((entry) => (
            <View key={entry.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: entry.color }]} />
              <Text style={[styles.legendItemText, { color: colors.textSecondary }]}>
                {entry.label}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[styles.legendNote, { color: colors.textSecondary }]}>
          New tyres: {NEW_TYRE_LIFE_KM.toLocaleString()} km lifespan · Old/spare: {AVERAGE_TOTAL_TYRE_LIFE_KM.toLocaleString()} km ({MIN_SAFE_TREAD_MM.toFixed(1)}–{NEW_TREAD_DEPTH_MM.toFixed(1)} mm usable tread).
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  header: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: { fontSize: 17, fontWeight: '900', letterSpacing: -0.3, flexShrink: 1 },
  subMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  subtitle: { fontSize: 12, fontWeight: '600' },
  manageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  manageButtonText: { fontSize: 12, fontWeight: '800' },

  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  kpiLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.9 },
  kpiValue: { fontSize: 14, fontWeight: '900', letterSpacing: -0.2 },

  // Chassis diagram bay
  chassisBay: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    gap: 8,
  },
  directionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  sideHint: { fontSize: 9, fontWeight: '800', letterSpacing: 1.2, opacity: 0.7 },
  frontPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  frontPillText: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1, color: '#0D9488' },
  rearLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
    textAlign: 'center',
    opacity: 0.6,
    marginTop: -2,
  },

  diagramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  sideCol: {
    flex: 1,
    justifyContent: 'space-between',
    height: 184,
    paddingVertical: 8,
    gap: 12,
  },
  carCenterStage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  tyreGlyphCol: {
    height: 184,
    justifyContent: 'space-between',
    paddingVertical: 24,
  },
  tyreGlyphWrap: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  nodeCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 4,
  },
  nodeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  nodeAlignStart: {},
  nodeAlignEnd: { flexDirection: 'row-reverse' },
  nodePosBadge: {
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  nodePosText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  nodePercent: { fontSize: 13.5, fontWeight: '900', letterSpacing: -0.3 },
  nodeBarTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  nodeBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  nodeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  nodeTread: { fontSize: 9.5, fontWeight: '800' },
  nodeKm: { fontSize: 9, fontWeight: '600', flexShrink: 1 },
  nodeTyreTag: { fontSize: 9, fontWeight: '700', opacity: 0.78 },

  spareDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginTop: 2,
  },
  spareTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  spareTitle: { fontSize: 12.5, fontWeight: '800' },
  pausedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pausedBadgeText: { fontSize: 8.5, fontWeight: '800', letterSpacing: 0.6 },
  spareSubtitle: { fontSize: 11, fontWeight: '600' },
  sparePercent: { fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },

  tipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tipText: { flex: 1, fontSize: 12, fontWeight: '700', lineHeight: 16 },

  // Position rotation manager
  positionEditor: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  positionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  positionCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  positionCardTitle: { fontSize: 13.5, fontWeight: '800' },
  positionCardSubtitle: { fontSize: 11, marginTop: 1 },
  positionBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  positionBadgeText: { fontSize: 11, fontWeight: '800' },
  assignmentChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  assignmentChip: {
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  assignmentChipText: { fontSize: 11.5, fontWeight: '800' },

  // Detailed wear cards
  analyticsList: { gap: 9 },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    marginLeft: 2,
  },
  detailCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringText: { fontSize: 11, fontWeight: '900', letterSpacing: -0.3 },
  cardNameBlock: { flex: 1, minWidth: 0, gap: 3 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locName: { fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  toneChip: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1.5 },
  toneChipText: { fontSize: 9.5, fontWeight: '800' },
  treadLabel: { fontSize: 11, fontWeight: '600' },
  treadBarRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  treadLimit: { fontSize: 9.5, fontWeight: '700' },
  treadBarTrack: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  treadBarFill: { height: '100%', borderRadius: 3 },
  treadCurrent: { fontSize: 10.5, fontWeight: '800', minWidth: 42, textAlign: 'right' },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  editCard: {
    padding: 12,
    borderRadius: 15,
    borderWidth: 1,
    gap: 11,
  },
  dropSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  healthProgression: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  progressionText: { fontSize: 13, fontWeight: '700' },
  progressionTextBold: { fontSize: 14.5, fontWeight: '900' },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  actionChipText: { fontSize: 12, fontWeight: '800' },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  hintText: { flex: 1, fontSize: 11.5, lineHeight: 16 },
  treadInputWrap: { gap: 6 },
  treadInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    padding: 8,
  },
  treadStepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  treadValueText: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  editorActions: { flexDirection: 'row', gap: 9 },
  pillActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  pillActionBtnText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },

  legend: { gap: 6, paddingTop: 2 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendItemText: { fontSize: 10.5, fontWeight: '700' },
  legendNote: { fontSize: 10.5, lineHeight: 15, textAlign: 'center' },
});
