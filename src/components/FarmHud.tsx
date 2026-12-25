import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import {
  CROP_CATALOG,
  ELEVATORS,
  FARM_MISSIONS,
  FARM_ZONES,
  HIGHWAY_LOOP_WAYPOINTS,
} from '../game/config';
import { localizeBanner, localizeEntityName, TRANSLATIONS, type LanguageId } from '../game/i18n';
import { multiplayerClient, useMultiplayer, type RemotePlayer } from '../game/multiplayer';
import { ChatWidget } from './ChatWidget';
import { MultiplayerModal } from './MultiplayerModal';
import {
  IconCamera,
  IconClose,
  IconCrane,
  IconHeadlights,
  IconHorn,
  IconKeyboard,
  IconLightbulb,
  IconLog,
  IconRefresh,
  IconSaw,
  IconSettings,
  IconSteerLeft,
  IconSteerRight,
  IconSwitchCar,
} from './GameIcons';
import {
  CAR_WASH_POS,
  FARM_BRIDGES,
  HIGHWAY_TUNNEL_PORTALS,
  MAP_BUILDINGS,
  MAP_FIELDS,
  MAP_LANDMARK_ICONS,
  MAP_ROADS,
  MAP_SCALE,
  NE_CREEK_POLYLINE,
  OWN_STORAGE_SILO,
  RIVER_POLYLINE,
  SHOP_DEALERSHIP_POS,
} from '../game/mapLayout';
import {
  RAIL_EDGES,
  RAIL_NETWORK_STATIONS,
  RAIL_NODES,
} from '../game/railNetwork';
import type {
  CameraMode,
  CropKind,
  HudSnapshot,
  MapLandmarkIcon,
  StorageCropKey,
  TimeOfDayId,
} from '../game/types';
function formatGameClock(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

interface FarmHudProps {
  hud: HudSnapshot;
  language: LanguageId;
  collapsed: boolean;
  muted: boolean;
  onToggleCollapse: () => void;
  onPause: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onResetVehicles: () => void;
  onEnterExitVehicle: () => void;
  onCycleVehicle: () => void;
  onTeleportToShop: () => void;
  onOpenShop: () => void;
  onOpenZooShop: () => void;
  onOpenElevators: () => void;
  onToggleDriveTrain: () => void;
  onCycleCityJob: () => void;
  onPlantTree: () => void;
  onWaterTree: () => void;
  onFertilizeTree: () => void;
  onHarvestTree: () => void;
  onTrainStationAction: () => void;
  onCycleTrainSwitch: (pref?: 'straight' | 'left' | 'right') => void;
  onSetTrainTrack: (idx: number) => void;
  onDeliverSpecialStation: () => void;
  onSelectSeederCrop: (crop: CropKind) => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onToggleLights: () => void;
  onToggleHazards: () => void;
  onToggleBodyPart: (part: 'doors' | 'hood' | 'rear' | 'all') => void;
  onHorn: () => void;
  onToggleHitch: () => void;
  onToggleDump: () => void;
  onToggleSeederDrop: () => void;
  onToggleSeederLid: () => void;
  onToggleCombineAuger: () => void;
  onToggleCombineTransfer: () => void;
  onToggleGps: () => void;
  onToggleHiredWorker: () => void;
  onWashVehicle: () => void;
  onRefuelVehicle: () => void;
  onStoreCargo: () => void;
  onWithdrawCargo: (crop: StorageCropKey) => void;
  onDeliverLivestockFeed: () => void;
  onDeliverBalesDepot: () => void;
  onBuyField: (fieldId?: string) => void;
  onTouchInput: (patch: { throttle?: number; steer?: number; handbrake?: boolean }) => void;
  onCraneInput?: (patch: { yaw?: number; boom?: number; stick?: number; action?: boolean; reset?: boolean }) => void;
  onRemoteTimeOfDayChange?: (timeOfDay: TimeOfDayId) => void;
}

const LANDMARK_BADGE_COLORS: Record<
  MapLandmarkIcon['icon'],
  { bg: string; fg: string }
> = {
  pigs: { bg: '#F472B6', fg: '#230916' },
  sheep: { bg: '#E2E8F0', fg: '#0F172A' },
  cows: { bg: '#FB923C', fg: '#231004' },
  storage: { bg: '#FACC15', fg: '#1D1502' },
  shop: { bg: '#06B6D4', fg: '#041C24' },
  zoo: { bg: '#EC4899', fg: '#FFFFFF' },
  bale_depot: { bg: '#EAB308', fg: '#1F1602' },
  dairy: { bg: '#F8FAFC', fg: '#0369A1' },
  manure_depot: { bg: '#78350F', fg: '#FDE68A' },
  water_tower: { bg: '#0284C7', fg: '#FFFFFF' },
  elevator: { bg: '#F59E0B', fg: '#1F1302' },
  biogas: { bg: '#F59E0B', fg: '#1F1302' },
  train: { bg: '#38BDF8', fg: '#051A28' },
  port: { bg: '#A855F7', fg: '#FFFFFF' },
  windmill: { bg: '#EC4899', fg: '#FFFFFF' },
  sawmill: { bg: '#84CC16', fg: '#112202' },
  spinnery: { bg: '#D97706', fg: '#FFFFFF' },
  fuel: { bg: '#EF4444', fg: '#FFFFFF' },
  wash: { bg: '#0EA5E9', fg: '#FFFFFF' },
  bakery: { bg: '#FDBA74', fg: '#291303' },
};

/**
 * Pure vector SVG icon glyph drawn centered at (0, 0) in [-7, +7] units.
 * Used both inside SatelliteMapSvg and inside the Full Map Legend.
 */
function LandmarkVectorGlyph({
  icon,
  fg,
}: {
  icon: MapLandmarkIcon['icon'];
  fg: string;
}) {
  switch (icon) {
    case 'fuel':
      return (
        <g fill="none" stroke={fg} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-4.5" y="-4.5" width="6.2" height="9" rx="1" fill={fg} stroke="none" />
          <rect x="-3.4" y="-3.3" width="4" height="2.6" rx="0.4" fill="#EF4444" stroke="none" />
          <path d="M1.8 -3 L4 -1 L4 3.4 Q4 4.4 3 4.4 L1.8 4.4" />
        </g>
      );
    case 'wash':
      return (
        <g fill={fg} stroke={fg} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="-3.2" cy="-4.2" r="0.9" stroke="none" />
          <circle cx="0" cy="-5" r="1.05" stroke="none" />
          <circle cx="3.2" cy="-4.2" r="0.9" stroke="none" />
          <path d="M-5.2 2 L-4 -1 L4 -1 L5.2 2 Z" stroke="none" />
          <rect x="-5.8" y="1.6" width="11.6" height="2.6" rx="0.9" stroke="none" />
          <circle cx="-3.3" cy="4.5" r="1.25" stroke="none" />
          <circle cx="3.3" cy="4.5" r="1.25" stroke="none" />
        </g>
      );
    case 'shop':
      return (
        <g fill="none" stroke={fg} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-5.6 -3.8 H-3.6 L-2.2 2.2 H4.1 L5.4 -1.6 H-2.9" />
          <circle cx="-1.6" cy="4.6" r="1.15" fill={fg} stroke="none" />
          <circle cx="3.5" cy="4.6" r="1.15" fill={fg} stroke="none" />
        </g>
      );
    case 'pigs':
      return (
        <g fill={fg}>
          <ellipse cx="0" cy="0.6" rx="4.9" ry="3.8" />
          <polygon points="-4.6,-1.6 -5.4,-4.8 -2.1,-2.7" />
          <polygon points="4.6,-1.6 5.4,-4.8 2.1,-2.7" />
          <ellipse cx="0" cy="1.8" rx="2.3" ry="1.5" fill="#F472B6" />
          <circle cx="-0.85" cy="1.8" r="0.55" fill={fg} />
          <circle cx="0.85" cy="1.8" r="0.55" fill={fg} />
        </g>
      );
    case 'sheep':
      return (
        <g fill={fg}>
          <circle cx="-2.6" cy="-1.2" r="2.3" />
          <circle cx="2.6" cy="-1.2" r="2.3" />
          <circle cx="0" cy="-2.8" r="2.4" />
          <circle cx="-2.1" cy="2.1" r="2.2" />
          <circle cx="2.1" cy="2.1" r="2.2" />
          <ellipse cx="0" cy="1.6" rx="2.1" ry="2.6" fill="#0F172A" />
          <circle cx="-0.8" cy="1.1" r="0.45" fill="#FFFFFF" />
          <circle cx="0.8" cy="1.1" r="0.45" fill="#FFFFFF" />
        </g>
      );
    case 'cows':
      return (
        <g fill={fg}>
          <path d="M-5.4 -3.8 Q-3.8 -5.4 -2 -3.3 L2 -3.3 Q3.8 -5.4 5.4 -3.8 Q4.2 -1.6 3.5 -1.3 L3.1 2.8 Q0 5.4 -3.1 2.8 L-3.5 -1.3 Q-4.2 -1.6 -5.4 -3.8 Z" />
          <ellipse cx="0" cy="2.2" rx="2.4" ry="1.5" fill="#FB923C" />
          <circle cx="-0.9" cy="2.2" r="0.5" fill={fg} />
          <circle cx="0.9" cy="2.2" r="0.5" fill={fg} />
        </g>
      );
    case 'storage':
      return (
        <polygon
          fill={fg}
          points="0,-5.6 1.6,-1.8 5.6,-1.5 2.5,1.1 3.5,5.1 0,2.9 -3.5,5.1 -2.5,1.1 -5.6,-1.5 -1.6,-1.8"
        />
      );
    case 'biogas':
    case 'elevator':
      return (
        <g fill={fg}>
          <rect x="-4.8" y="-2.2" width="4.2" height="7" rx="0.6" />
          <path d="M-4.8 -2.2 Q-2.7 -5.5 -0.6 -2.2 Z" />
          <rect x="0.6" y="-1.0" width="4.2" height="5.8" rx="0.6" />
          <path d="M0.6 -1.0 Q2.7 -4.0 4.8 -1.0 Z" />
        </g>
      );
    case 'train':
      return (
        <g fill={fg}>
          <rect x="-4.1" y="-4.6" width="8.2" height="7.6" rx="1.3" />
          <rect x="-2.6" y="-3.2" width="5.2" height="2.4" rx="0.5" fill="#38BDF8" />
          <circle cx="-2.2" cy="1.2" r="0.8" fill="#38BDF8" />
          <circle cx="2.2" cy="1.2" r="0.8" fill="#38BDF8" />
          <line x1="-3.6" y1="3.4" x2="-4.8" y2="5.2" stroke={fg} strokeWidth="1.2" />
          <line x1="3.6" y1="3.4" x2="4.8" y2="5.2" stroke={fg} strokeWidth="1.2" />
        </g>
      );
    case 'port':
      return (
        <g fill="none" stroke={fg} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="0" cy="-4.1" r="1.2" />
          <line x1="0" y1="-2.8" x2="0" y2="4.6" />
          <line x1="-3.1" y1="-0.8" x2="3.1" y2="-0.8" />
          <path d="M-4.4 2.2 Q0 6.2 4.4 2.2" />
        </g>
      );
    case 'windmill':
      return (
        <g fill="none" stroke={fg} strokeWidth="1.35" strokeLinecap="round">
          <polygon points="-2.4,5.2 2.4,5.2 1.2,-0.5 -1.2,-0.5" fill={fg} stroke="none" />
          <line x1="-4.5" y1="-4.5" x2="4.5" y2="2.5" />
          <line x1="4.5" y1="-4.5" x2="-4.5" y2="2.5" />
          <circle cx="0" cy="-1.0" r="1.1" fill={fg} stroke="none" />
        </g>
      );
    case 'sawmill':
      return (
        <g fill={fg}>
          <circle cx="0" cy="0" r="4.4" />
          <circle cx="0" cy="0" r="1.5" fill="#84CC16" />
          <polygon points="0,-5.8 -1,-4.1 1,-4.1" />
          <polygon points="0,5.8 -1,4.1 1,4.1" />
          <polygon points="-5.8,0 -4.1,-1 -4.1,1" />
          <polygon points="5.8,0 4.1,-1 4.1,1" />
          <polygon points="4.1,-4.1 2.4,-3.5 3.5,-2.4" />
          <polygon points="-4.1,4.1 -2.4,3.5 -3.5,2.4" />
        </g>
      );
    case 'spinnery':
      return (
        <g fill="none" stroke={fg} strokeWidth="1.2">
          <circle cx="0" cy="0" r="4.2" />
          <path d="M-3.5 -1.5 Q0 -3.2 3.5 -1.5" />
          <path d="M-3.5 1.5 Q0 3.2 3.5 1.5" />
          <path d="M-1.5 -3.6 Q1.2 0 -1.5 3.6" />
        </g>
      );
    case 'bakery':
      return (
        <g fill={fg}>
          <ellipse cx="0" cy="1.2" rx="4.8" ry="2.9" />
          <line x1="-2.2" y1="-0.3" x2="-1.2" y2="1.7" stroke="#291303" strokeWidth="1" />
          <line x1="0" y1="-0.5" x2="0.8" y2="1.7" stroke="#291303" strokeWidth="1" />
          <line x1="2.1" y1="-0.3" x2="2.8" y2="1.7" stroke="#291303" strokeWidth="1" />
        </g>
      );
    case 'zoo':
      return (
        <g fill={fg}>
          <circle cx="0" cy="1.5" r="3.1" />
          <circle cx="-3.6" cy="-2.2" r="1.45" />
          <circle cx="-1.3" cy="-4.0" r="1.45" />
          <circle cx="1.3" cy="-4.0" r="1.45" />
          <circle cx="3.6" cy="-2.2" r="1.45" />
        </g>
      );
    case 'bale_depot':
      return (
        <g fill={fg}>
          <rect x="-5.2" y="0.6" width="4.8" height="3.8" rx="0.7" />
          <rect x="0.4" y="0.6" width="4.8" height="3.8" rx="0.7" />
          <rect x="-2.4" y="-4.0" width="4.8" height="3.8" rx="0.7" />
        </g>
      );
    case 'dairy':
      return (
        <g fill={fg}>
          <rect x="-2.3" y="-5.2" width="4.6" height="1.5" rx="0.5" />
          <path d="M-2.2 -3.6 L-3.6 -0.8 V4.6 Q-3.6 5.4 -2.8 5.4 H2.8 Q3.6 5.4 3.6 4.6 V-0.8 L2.2 -3.6 Z" />
          <rect x="-2.4" y="0.2" width="4.8" height="2.4" rx="0.4" fill="#F8FAFC" />
        </g>
      );
    case 'manure_depot':
      return (
        <g fill={fg}>
          <path d="M-5.2 4.4 Q-4.6 0.2 -1.8 -0.6 Q-2.2 -3.8 0 -4.8 Q2.2 -3.8 1.8 -0.6 Q4.6 0.2 5.2 4.4 Z" />
        </g>
      );
    case 'water_tower':
      return (
        <g fill={fg}>
          <path d="M0 -5.6 C2.8 -1.8 4.4 0.5 4.4 2.4 A4.4 4.4 0 1 1 -4.4 2.4 C-4.4 0.5 -2.8 -1.8 0 -5.6 Z" />
        </g>
      );
  }
}

function LandmarkLegendIcon({ icon }: { icon: MapLandmarkIcon['icon'] }) {
  const c = LANDMARK_BADGE_COLORS[icon];
  return (
    <svg viewBox="-12 -12 24 24" className="h-5 w-5 shrink-0">
      <circle r="10.5" fill={c.bg} stroke="#FFFFFF" strokeWidth="1.4" />
      <LandmarkVectorGlyph icon={icon} fg={c.fg} />
    </svg>
  );
}

const S = MAP_SCALE;

function SatelliteMapSvg({
  hud,
  missionZoneId,
  navColor,
  playerMapPos,
  detailed = false,
  selectedFieldId = null,
  onSelectField,
  cityLabel = 'МІСТО',
  remotePlayers = [],
  localUid = null,
}: {
  hud: HudSnapshot;
  missionZoneId: string;
  navColor: string;
  playerMapPos: { x: number; z: number; yaw: number };
  detailed?: boolean;
  selectedFieldId?: string | null;
  onSelectField?: (fieldId: string) => void;
  cityLabel?: string;
  remotePlayers?: RemotePlayer[];
  localUid?: string | null;
}) {
  const riverPolylineAttr = RIVER_POLYLINE.map((p) => `${p.x},${p.z}`).join(' ');
  const creekPolylineAttr = NE_CREEK_POLYLINE.map((p) => `${p.x},${p.z}`).join(' ');
  const highwayPointsAttr = HIGHWAY_LOOP_WAYPOINTS.map((p) => `${p.x},${p.z}`).join(' ');

  return (
    <svg viewBox="-1595 -735 2330 1470" className="h-full w-full">
      {/* Base Terracotta Highland Terrain (Farm + 1.5x Separate West City Extension) */}
      <rect x="-1610" y="-750" width="2360" height="1500" fill="#9A4E23" />

      {/* Great Intercity Forest Green Belt ("Великий Ліс") between City and Farm! */}
      <rect
        x="-762"
        y="-410"
        width="142"
        height="860"
        rx="18"
        fill="#1F5624"
        opacity="0.86"
        stroke="#4ADE80"
        strokeWidth="3"
        strokeDasharray="12 10"
      />

      {/* Separate 1.5x West Ukrainian City ("МІСТО" + Хлібозавод) Urban District Base on Minimap */}
      <rect
        x="-1525"
        y="-390"
        width="770"
        height="840"
        rx="24"
        fill="#525A65"
        stroke="#FACC15"
        strokeWidth="7"
      />
      <rect x="-1062" y="18" width="56" height="72" rx="8" fill="#4F7F2B" opacity="0.92" />
      <text
        x="-1140"
        y="-406"
        textAnchor="middle"
        fill="#FDE047"
        fontSize="58"
        fontWeight="900"
      >
        {cityLabel}
      </text>

      {/* Highland ridge contours scaled 3x */}
      <path
        d="M -750 -600 Q -360 -675 0 -624 T 750 -585 L 750 -750 L -750 -750 Z"
        fill="#7E3D19"
        opacity="0.7"
      />
      <ellipse cx={32 * S} cy={-38 * S} rx={44 * S} ry={38 * S} fill="#823E18" opacity="0.55" />
      <ellipse cx={144 * S} cy={-14 * S} rx={28 * S} ry={42 * S} fill="#823E18" opacity="0.6" />

      {/* Lush Olive-Green Valleys & Meadow Pockets (3x scale) */}
      <ellipse cx={-164 * S} cy={-98 * S} rx={46 * S} ry={48 * S} fill="#638621" opacity="0.9" />
      <ellipse cx={-66 * S} cy={-102 * S} rx={30 * S} ry={86 * S} fill="#658822" opacity="0.85" />
      <ellipse cx={136 * S} cy={-164 * S} rx={78 * S} ry={58 * S} fill="#5D801F" opacity="0.92" />
      <ellipse cx={174 * S} cy={40 * S} rx={42 * S} ry={96 * S} fill="#628520" opacity="0.88" />
      <ellipse cx={14 * S} cy={78 * S} rx={50 * S} ry={62 * S} fill="#648922" opacity="0.92" />
      <ellipse cx={-164 * S} cy={70 * S} rx={52 * S} ry={68 * S} fill="#608420" opacity="0.9" />
      <ellipse cx={42 * S} cy={186 * S} rx={78 * S} ry={34 * S} fill="#638721" opacity="0.9" />
      <ellipse cx={-112 * S} cy={166 * S} rx={56 * S} ry={44 * S} fill="#547320" opacity="0.85" />

      {/* NW Reservoir Lake & SE Port Sea Bay (3x scale) */}
      <path
        d="M -750 -750 L -486 -750 Q -444 -582 -528 -480 L -750 -534 Z"
        fill="#1B8594"
      />
      <path
        d="M 408 750 Q 474 558 750 474 L 750 750 Z"
        fill="#1B8594"
      />

      {/* Winding Blue River (shoreline casing + water fill) */}
      <polyline
        points={riverPolylineAttr}
        fill="none"
        stroke="#135E69"
        strokeWidth="76"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {RIVER_POLYLINE.slice(0, -1).map((a, idx) => {
        const b = RIVER_POLYLINE[idx + 1];
        const w = a.halfW + b.halfW;
        return (
          <line
            key={`rv-${idx}`}
            x1={a.x}
            y1={a.z}
            x2={b.x}
            y2={b.z}
            stroke="#1B8594"
            strokeWidth={w}
            strokeLinecap="round"
          />
        );
      })}

      {/* NE Mountain Creek */}
      <polyline
        points={creekPolylineAttr}
        fill="none"
        stroke="#2296A6"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* NW Curved Concrete Hydro Dam & SE Concrete Port Dock */}
      <path
        d="M -624 -432 Q -642 -582 -456 -624"
        fill="none"
        stroke="#BDBAB2"
        strokeWidth="32"
        strokeLinecap="round"
      />
      <rect x="600" y="546" width="132" height="156" rx="8" fill="#B5B2AA" stroke="#5A5852" strokeWidth="5" />
      <rect x="570" y="588" width="72" height="42" rx="5" fill="#9E9B94" />

      {/* 4-Track Multi-Branch Elevated Railway Grid (Outer Ring + Central 6-Lane Expressway Shortcut + E-W Shortcut!) */}
      {RAIL_EDGES.map((e) => (
        <g key={`re-${e.id}`}>
          <line
            x1={e.x1}
            y1={e.z1}
            x2={e.x2}
            y2={e.z2}
            stroke="#1E293B"
            strokeWidth="20"
            strokeLinecap="round"
          />
          <line
            x1={e.x1}
            y1={e.z1}
            x2={e.x2}
            y2={e.z2}
            stroke={e.isShortcut ? '#34D399' : '#38BDF8'}
            strokeWidth="6.5"
            strokeDasharray="16 10"
            strokeLinecap="round"
          />
        </g>
      ))}
      {Object.values(RAIL_NODES).map((nd) => (
        <circle
          key={nd.id}
          cx={nd.x}
          cy={nd.z}
          r="11"
          fill="#0F172A"
          stroke="#FACC15"
          strokeWidth="3.5"
        />
      ))}
      {RAIL_NETWORK_STATIONS.map((st) => (
        <circle
          key={st.id}
          cx={st.x}
          cy={st.z}
          r="15"
          fill={st.accentHex}
          stroke="#FFFFFF"
          strokeWidth="4"
        />
      ))}
      {/* Live Player Freight Train Marker on the 4-Track Elevated Railway */}
      <g
        transform={`translate(${hud.playerTrainPos.x}, ${hud.playerTrainPos.z}) rotate(${(-hud.playerTrainPos.yaw * 180) / Math.PI})`}
      >
        <rect x="-10" y="-28" width="20" height="56" rx="5" fill="#2563EB" stroke="#FACC15" strokeWidth="4.5" />
      </g>

      {/* Road Network (crisp readable widths at 1470 viewBox, including 6-lane central highway) */}
      {MAP_ROADS.map((r, i) => (
        <line
          key={`rd-case-${i}`}
          x1={r.x1}
          y1={r.z1}
          x2={r.x2}
          y2={r.z2}
          stroke={r.surface === 'asphalt' ? '#232528' : '#574635'}
          strokeWidth={r.lanes === 6 ? 34 : r.width + 13}
          strokeLinecap="round"
        />
      ))}
      {MAP_ROADS.map((r, i) => (
        <line
          key={`rd-fill-${i}`}
          x1={r.x1}
          y1={r.z1}
          x2={r.x2}
          y2={r.z2}
          stroke={r.surface === 'asphalt' ? '#464A4F' : '#856B4E'}
          strokeWidth={r.lanes === 6 ? 26 : r.width + 6}
          strokeLinecap="round"
        />
      ))}
      {/* Yellow center median line along the 6-lane North-South Expressway */}
      <line
        x1={-36 * S}
        y1={-236 * S}
        x2={-36 * S}
        y2={236 * S}
        stroke="#FACC15"
        strokeWidth="2.6"
        opacity="0.9"
      />

      {/* Subtle AI perimeter circuit guide */}
      <polygon
        points={highwayPointsAttr}
        fill="none"
        stroke="#D4A74A"
        strokeWidth="2.4"
        strokeDasharray="14 14"
        opacity="0.42"
      />

      {/* Central Base Farmyard Concrete Pad, Town Dealership Pad & Car Wash Pad */}
      <rect x="6" y="138" width="108" height="84" rx="10" fill="#6F6B64" stroke="#45423D" strokeWidth="4" />
      <rect
        x={SHOP_DEALERSHIP_POS.x - 42}
        y={SHOP_DEALERSHIP_POS.z - 28}
        width="84"
        height="56"
        rx="10"
        fill="#0E7490"
        opacity="0.7"
      />
      <rect
        x={CAR_WASH_POS.x - 24}
        y={CAR_WASH_POS.z - 18}
        width="48"
        height="36"
        rx="8"
        fill="#0284C7"
        opacity="0.7"
      />

      {/* N/S 6-Lane Mountain Highway Tunnel Portal markers (NPC Only) */}
      {[HIGHWAY_TUNNEL_PORTALS.north, HIGHWAY_TUNNEL_PORTALS.south].map((portal, idx) => (
        <g key={`tun-${idx}`}>
          <rect
            x={portal.x - 28}
            y={portal.z - 14}
            width="56"
            height="28"
            rx="5"
            fill="#18181B"
            stroke="#FACC15"
            strokeWidth="4"
          />
          <line
            x1={portal.x - 24}
            y1={portal.z}
            x2={portal.x + 24}
            y2={portal.z}
            stroke="#EF4444"
            strokeWidth="4"
          />
        </g>
      ))}

      {/* 8 Wide Bridges */}
      {FARM_BRIDGES.map((b) => {
        const visualW = Math.max(b.width * 1.85, 24);
        return (
          <rect
            key={b.id}
            x={b.x - visualW * 0.5}
            y={b.z - b.length * 0.46}
            width={visualW}
            height={b.length * 0.92}
            rx="5"
            fill="#C9A87C"
            stroke="#403B36"
            strokeWidth="4"
            transform={`rotate(${(-b.yaw * 180) / Math.PI}, ${b.x}, ${b.z})`}
          />
        );
      })}

      {/* 20 Agricultural Fields (Unowned = clean brown earth, Owned grass = green, Owned wheat = golden-brown) */}
      {MAP_FIELDS.map((f) => {
        const isOwned = hud.ownedFieldIds.includes(f.id);
        const isGrass = isOwned && f.kind === 'grass';
        const isSelected = detailed && selectedFieldId === f.id;
        const isTarget = !hud.pendingDeliveryZonePos && f.id === missionZoneId;
        const badgeR = detailed ? 16 : 19;
        return (
          <g
            key={f.id}
            onClick={detailed && onSelectField ? () => onSelectField(f.id) : undefined}
            style={detailed ? { cursor: 'pointer' } : undefined}
          >
            <rect
              x={f.x - f.width / 2}
              y={f.z - f.length / 2}
              width={f.width}
              height={f.length}
              rx="9"
              fill={isGrass ? '#5B8722' : isOwned ? '#9A7826' : '#6F4324'}
              stroke={
                isSelected
                  ? '#22D3EE'
                  : isTarget
                    ? navColor
                    : isOwned
                      ? '#22C55E'
                      : '#D97706'
              }
              strokeWidth={isSelected || isTarget ? 10 : isOwned ? 6 : 4}
            />
            <circle
              cx={f.x}
              cy={f.z}
              r={badgeR}
              fill={isOwned ? '#22C55E' : '#FEF3C7'}
              stroke="#1E1E1E"
              strokeWidth="3.2"
            />
            {isOwned ? (
              <path
                d={`M${f.x - 8},${f.z + 1} L${f.x - 2},${f.z + 7} L${f.x + 9},${f.z - 6}`}
                fill="none"
                stroke="#052E16"
                strokeWidth="4.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <text
                x={f.x}
                y={f.z + 6}
                textAnchor="middle"
                fill="#78350F"
                fontSize={detailed ? '18' : '21'}
                fontWeight="900"
              >
                ₴
              </text>
            )}
          </g>
        );
      })}

      {/* Dark Building Footprints */}
      {MAP_BUILDINGS.map((b, idx) => {
        const bw = Math.max(b.w * 1.4, 20);
        const bd = Math.max(b.d * 1.4, 18);
        return (
          <rect
            key={`bld-${idx}`}
            x={b.x - bw / 2}
            y={b.z - bd / 2}
            width={bw}
            height={bd}
            rx="4"
            fill="#1B1B1D"
            stroke="#4B5563"
            strokeWidth="3"
          />
        );
      })}

      {/* Target Mission / Delivery Halo Ring */}
      {/* Road-Following GPS Navigator Route Polyline along actual roads & bridges (ONLY when GPS is ON!) */}
      {hud.gpsEnabled && hud.navRoutePoints.length >= 2 && (
        <g>
          <polyline
            points={hud.navRoutePoints.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')}
            fill="none"
            stroke="#06B6D4"
            strokeWidth={detailed ? 22 : 30}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.92"
          />
          <polyline
            points={hud.navRoutePoints.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ')}
            fill="none"
            stroke="#ECFEFF"
            strokeWidth={detailed ? 7 : 10}
            strokeDasharray="18 14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Selected Elevator / Pending Delivery Target Pulse Ring (ONLY when GPS is ON or pending shop delivery!) */}
      {hud.pendingDeliveryZonePos ? (
        <circle
          cx={hud.pendingDeliveryZonePos.x}
          cy={hud.pendingDeliveryZonePos.z}
          r="52"
          fill="none"
          stroke="#06B6D4"
          strokeWidth="10"
        />
      ) : hud.gpsEnabled ? (
        (() => {
          const selElv = ELEVATORS.find((e) => e.id === hud.selectedElevatorId) ?? ELEVATORS[0];
          const tz = FARM_ZONES.find((z) => z.id === missionZoneId);
          const gx = selElv?.x ?? tz?.x;
          const gz = selElv?.z ?? tz?.z;
          return gx !== undefined && gz !== undefined ? (
            <circle cx={gx} cy={gz} r="54" fill="none" stroke={selElv?.accentHex ?? navColor} strokeWidth="11" />
          ) : null;
        })()
      ) : null}

      {/* Map Landmark Badges (pure SVG vector icons — no text abbreviations, no NPC dots) */}
      {MAP_LANDMARK_ICONS.map((lm) => {
        const c = LANDMARK_BADGE_COLORS[lm.icon];
        const scale = detailed ? 2.5 : 2.85;
        return (
          <g key={lm.id} transform={`translate(${lm.x}, ${lm.z}) scale(${scale})`}>
            <circle r="10.2" fill={c.bg} stroke="#FFFFFF" strokeWidth="1.6" />
            <LandmarkVectorGlyph icon={lm.icon} fg={c.fg} />
          </g>
        );
      })}

      {/* Live NPC Field Worker Machines (hijackable GTA-style with [E]!) */}
      {hud.npcWorkerDots.map((npc) => (
        <g
          key={npc.id}
          transform={`translate(${npc.x}, ${npc.z}) rotate(${(-npc.yaw * 180) / Math.PI})`}
        >
          <rect
            x="-13"
            y="-20"
            width="26"
            height="40"
            rx="6"
            fill="#F59E0B"
            stroke="#111827"
            strokeWidth="5"
          />
          <circle cx="0" cy="0" r="6" fill="#FFFFFF" />
        </g>
      ))}

      {/* Owned Fleet Vehicles */}
      {hud.ownedVehicles.map((ov) => {
        const fill =
          ov.kind === 'zil130'
            ? '#38BDF8'
            : ov.kind === 'kamaz'
              ? '#F97316'
              : ov.kind === 'man'
                ? '#10B981'
                : ov.kind === 'combine' || ov.kind === 'combine_claas' || ov.kind === 'combine_nh'
                  ? '#84CC16'
                  : ov.kind === 't25' ||
                      ov.kind === 'mtz82' ||
                      ov.kind === 'yumz6' ||
                      ov.kind === 't150k' ||
                      ov.kind === 'k700' ||
                      ov.kind === 'johnDeere' ||
                      ov.kind === 'fendt942' ||
                      ov.kind === 'case380' ||
                      ov.kind === 'forestry_harvester' ||
                      ov.kind === 'forestry_forwarder'
                    ? '#FACC15'
                    : ov.kind === 'uaz452'
                      ? '#6EE7B7'
                      : '#EF4444';
        return (
          <g
            key={ov.id}
            transform={`translate(${ov.x}, ${ov.z}) rotate(${(-ov.yaw * 180) / Math.PI})`}
          >
            <rect
              x="-12"
              y="-19"
              width="24"
              height="38"
              rx="6"
              fill={fill}
              stroke="#FFFFFF"
              strokeWidth="4.5"
            />
          </g>
        );
      })}

      {/* Remote Multiplayer Players (P2, P3...) */}
      {remotePlayers
        .filter((p) => !localUid || p.uid !== localUid)
        .map((p, idx) => (
          <g key={`mp-${p.uid}`} transform={`translate(${p.x}, ${p.z})`}>
            <g transform={`rotate(${(-p.yaw * 180) / Math.PI})`}>
              <polygon
                points="0,42 -26,-26 26,-26"
                fill="#22D3EE"
                stroke="#0F172A"
                strokeWidth="7"
              />
            </g>
            <g transform="translate(0, -68)">
              <rect
                x="-68"
                y="-26"
                width="136"
                height="44"
                rx="12"
                fill="rgba(15,23,42,0.9)"
                stroke="#22D3EE"
                strokeWidth="4"
              />
              <text
                x="0"
                y="6"
                textAnchor="middle"
                fill="#A5F3FC"
                fontSize={detailed ? '26' : '30'}
                fontWeight="900"
              >
                {`P${idx + 2} · ${(p.name || 'Гравець').slice(0, 7)}`}
              </text>
            </g>
          </g>
        ))}

      {/* Player Farmer Position Arrow (P1) */}
      <g transform={`translate(${playerMapPos.x}, ${playerMapPos.z})`}>
        <g transform={`rotate(${(-playerMapPos.yaw * 180) / Math.PI})`}>
          <polygon points="0,38 -25,-25 25,-25" fill="#FACC15" stroke="#111111" strokeWidth="6" />
        </g>
        {remotePlayers.length > 1 && (
          <g transform="translate(0, -64)">
            <rect
              x="-34"
              y="-24"
              width="68"
              height="40"
              rx="10"
              fill="rgba(15,23,42,0.9)"
              stroke="#FACC15"
              strokeWidth="4"
            />
            <text
              x="0"
              y="6"
              textAnchor="middle"
              fill="#FEF08A"
              fontSize={detailed ? '26' : '30'}
              fontWeight="900"
            >
              P1
            </text>
          </g>
        )}
      </g>
    </svg>
  );
}

export function FarmHud({
  hud,
  language,
  collapsed,
  muted,
  onToggleCollapse,
  onPause,
  onOpenSettings,
  onToggleMute,
  onResetVehicles: _onResetVehicles,
  onEnterExitVehicle,
  onCycleVehicle,
  onTeleportToShop,
  onOpenShop,
  onOpenZooShop,
  onOpenElevators,
  onToggleDriveTrain,
  onCycleCityJob,
  onPlantTree,
  onWaterTree,
  onFertilizeTree,
  onHarvestTree,
  onTrainStationAction,
  onCycleTrainSwitch,
  onSetTrainTrack,
  onDeliverSpecialStation,
  onSelectSeederCrop,
  onSetCameraMode,
  onToggleLights,
  onToggleHazards,
  onToggleBodyPart,
  onHorn,
  onToggleHitch,
  onToggleDump,
  onToggleSeederDrop,
  onToggleSeederLid,
  onToggleCombineAuger,
  onToggleCombineTransfer,
  onToggleGps,
  onToggleHiredWorker,
  onWashVehicle,
  onRefuelVehicle,
  onStoreCargo,
  onWithdrawCargo,
  onDeliverLivestockFeed,
  onDeliverBalesDepot,
  onBuyField,
  onTouchInput,
  onCraneInput,
  onRemoteTimeOfDayChange,
}: FarmHudProps) {
  const t = TRANSLATIONS[language];
  const { snapshot: mpSnapshot } = useMultiplayer(multiplayerClient);
  const [mpOpen, setMpOpen] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [topActionsExpanded, setTopActionsExpanded] = useState(false);
  const [selectedMapFieldId, setSelectedMapFieldId] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchCap = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isNativeApk = ua.includes('MolodetskaFarmaApp');
    const isAndroidWebView = /; wv\)/i.test(ua) || /Capacitor/i.test(ua);
    const forceMobile = window.location.search.includes('mobile=1');
    return (
      forceMobile ||
      isNativeApk ||
      isAndroidWebView ||
      coarse ||
      window.innerWidth <= 860 ||
      (touchCap && window.innerWidth <= 1180)
    );
  });
  const [cranePadOpen, setCranePadOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [craneKnob, setCraneKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isForestryMachine =
    hud.activeVehicleKind === 'forestry_harvester' || hud.activeVehicleKind === 'forestry_forwarder';

  useEffect(() => {
    if (!isForestryMachine) setCranePadOpen(false);
  }, [isForestryMachine]);

  useEffect(() => {
    const checkTouch = () => {
      const ua = navigator.userAgent || '';
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const touchCap = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const isNativeApk = ua.includes('MolodetskaFarmaApp');
      const isAndroidWebView = /; wv\)/i.test(ua) || /Capacitor/i.test(ua);
      const forceMobile = window.location.search.includes('mobile=1');
      setIsTouchDevice(
        forceMobile ||
          isNativeApk ||
          isAndroidWebView ||
          coarse ||
          window.innerWidth <= 860 ||
          (touchCap && window.innerWidth <= 1180),
      );
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    window.addEventListener('orientationchange', checkTouch);
    return () => {
      window.removeEventListener('resize', checkTouch);
      window.removeEventListener('orientationchange', checkTouch);
    };
  }, []);
  const selectedMapField = selectedMapFieldId
    ? MAP_FIELDS.find((f) => f.id === selectedMapFieldId) ?? null
    : null;
  const mission = FARM_MISSIONS[hud.missionIndex % FARM_MISSIONS.length];
  const targetZoneId =
    hud.missionStage === 'pickup' ? mission.pickupZoneId : mission.dropoffZoneId;
  const missionZone = FARM_ZONES.find((z) => z.id === targetZoneId) ?? FARM_ZONES[0];

  const navTarget = hud.pendingDeliveryZonePos
    ? {
        x: hud.pendingDeliveryZonePos.x,
        z: hud.pendingDeliveryZonePos.z,
        title: 'ДОСТАВКА З МАГАЗИНУ',
        prompt: `Прямуйте до ${hud.pendingDeliveryZonePos.label} та сядьте за кермо [E]`,
        color: '#06B6D4',
      }
    : {
        x: missionZone.x,
        z: missionZone.z,
        title: mission.title,
        prompt:
          hud.missionStage === 'pickup'
            ? mission.stepText
            : `Доставте вантаж до: ${missionZone.label}`,
        color: hud.missionStage === 'pickup' ? '#F59E0B' : '#22C55E',
      };

  const isOnFoot = hud.playerMode === 'onFoot';
  const activeVeh = hud.ownedVehicles.find((v) => v.id === hud.activeVehicleId);
  const playerMapPos = hud.drivingTrain
    ? hud.playerTrainPos
    : isOnFoot
      ? hud.farmerPos
      : activeVeh ?? hud.farmerPos;
  const distToTarget = Math.round(
    Math.hypot(playerMapPos.x - navTarget.x, playerMapPos.z - navTarget.z),
  );

  const ap = hud.activeVehicleAppearance;
  const bothDoorsOpen = ap.leftDoorOpen && ap.rightDoorOpen;
  const allOpen = bothDoorsOpen && ap.hoodOpen && ap.rearOpen;

  const CARGO_LABELS = t.cargoNames as Record<keyof HudSnapshot['cargo'] | string, string>;

  const isTractor =
    hud.activeVehicleKind === 't25' ||
    hud.activeVehicleKind === 'mtz82' ||
    hud.activeVehicleKind === 't150k' ||
    hud.activeVehicleKind === 'k700' ||
    hud.activeVehicleKind === 'johnDeere' ||
    hud.activeVehicleKind === 'fendt942' ||
    hud.activeVehicleKind === 'case380';
  const isCombine =
    hud.activeVehicleKind === 'combine' ||
    hud.activeVehicleKind === 'combine_claas' ||
    hud.activeVehicleKind === 'combine_nh';
  const canHitchVehicles = isTractor || hud.activeVehicleKind === 'man' || isCombine;

  // Vehicle-specific animated body controls — show ONLY buttons that actually work on the current vehicle!
  const hasDoors =
    hud.activeVehicleKind === 'combine' ||
    hud.activeVehicleKind === 'niva' ||
    hud.activeVehicleKind === 'uaz452' ||
    hud.activeVehicleKind === 'zil130' ||
    hud.activeVehicleKind === 'zil130_tanker' ||
    hud.activeVehicleKind === 'zil131_tractor' ||
    hud.activeVehicleKind === 'zil131_tanker' ||
    hud.activeVehicleKind === 'vaz_2103' ||
    hud.activeVehicleKind === 'vaz_2104' ||
    hud.activeVehicleKind === 'vaz_2105' ||
    hud.activeVehicleKind === 'vaz_2106' ||
    hud.activeVehicleKind === 'vaz_2107' ||
    hud.activeVehicleKind === 'vis_2345' ||
    hud.activeVehicleKind === 'kamaz' ||
    hud.activeVehicleKind === 'man' ||
    hud.activeVehicleKind === 't25' ||
    hud.activeVehicleKind === 'johnDeere' ||
    hud.activeVehicleKind === 'mtz82' ||
    hud.activeVehicleKind === 't150k' ||
    hud.activeVehicleKind === 'yumz6' ||
    hud.activeVehicleKind === 'vaz_2101' ||
    hud.activeVehicleKind === 'luaz_969' ||
    hud.activeVehicleKind === 'bogdan_a092' ||
    hud.activeVehicleKind === 'laz_695' ||
    hud.activeVehicleKind === 'paz_3205' ||
    hud.activeVehicleKind === 'gaz_66' ||
    hud.activeVehicleKind === 'gaz_66_kung' ||
    hud.activeVehicleKind === 'gaz_66_open' ||
    hud.activeVehicleKind === 'gaz_52' ||
    hud.activeVehicleKind === 'kraz_255' ||
    hud.activeVehicleKind === 'ural_tractor' ||
    hud.activeVehicleKind === 'kamaz_tractor' ||
    hud.activeVehicleKind === 'maz_500' ||
    hud.activeVehicleKind === 'maz_503' ||
    hud.activeVehicleKind === 'maz_504';
  const hasHood =
    hud.activeVehicleKind === 'kamaz' ||
    hud.activeVehicleKind === 't25';
  const hasRear =
    hud.activeVehicleKind === 'zil130' ||
    hud.activeVehicleKind === 'kamaz';
  const hasAnyBodyPart = hasDoors || hasHood || hasRear;
  const hoodPartLabel = hud.activeVehicleKind === 'kamaz' ? t.cab : t.hood;
  const rearPartLabel =
    hud.activeVehicleKind === 'zil130' || hud.activeVehicleKind === 'kamaz' ? t.bed : t.trunk;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none isolate">
      {/* TOP-LEFT CLUSTER: Clean 3x Satellite Minimap ONLY (Elevator Market moved cleanly into Settings!) */}
      <div className="fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] flex flex-col items-start gap-1.5 md:left-4 md:top-4">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setFullMapOpen((v) => !v);
          }}
          aria-label={t.map3x}
          title={t.map3x}
          className="pointer-events-auto group relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 border-amber-300/60 bg-[#3B2112] shadow-xl transition hover:border-amber-300 md:h-36 md:w-36"
        >
          <SatelliteMapSvg
            hud={hud}
            missionZoneId={missionZone.id}
            navColor={navTarget.color}
            playerMapPos={playerMapPos}
            cityLabel={t.cityMapLabel}
            remotePlayers={mpSnapshot.players}
            localUid={mpSnapshot.user?.uid ?? null}
          />
          {hud.gpsEnabled && hud.navRouteDistM > 0 && (
            <span className="font-mono-num absolute left-1 top-1 rounded bg-cyan-950/90 px-1.5 py-0.5 text-[9px] font-black text-cyan-300 shadow">
              GPS {hud.navRouteDistM} m
            </span>
          )}
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 group-hover:bg-amber-400 group-hover:text-stone-950">
            {t.map3x}
          </span>
        </button>
        {hud.activeVehicleHasWorker && (
          <div className="rounded-md border border-emerald-400/50 bg-emerald-950/90 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300 shadow">
            ● {t.workerActiveTag}
          </div>
        )}
      </div>

      {/* TOP-CENTER TRANSIENT EVENT BANNER */}
      {hud.lastEventBanner && (
        <div className="fixed left-1/2 top-60 z-20 w-[calc(100%-24px)] max-w-xs -translate-x-1/2 rounded-lg border border-amber-400/40 bg-[#191612]/95 px-4 py-2 text-center text-xs font-bold tracking-wide text-amber-300 shadow-xl md:top-28 md:w-auto md:max-w-md md:text-sm">
          {localizeBanner(hud.lastEventBanner, language)}
        </div>
      )}

      {/* TOP-RIGHT CLUSTER: Expandable Single-Row Quick Actions Icon + Settings/Clock + Balance + Audio + Pause */}
      <div className="pointer-events-auto fixed right-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-end gap-1.5 md:right-4 md:top-4">
        {topActionsExpanded && (
          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/94 px-2 py-1 shadow-2xl">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleVehicle();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-emerald-400/45 bg-emerald-950/90 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-900"
            >
              {t.switchAuto}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTeleportToShop();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-amber-400/45 bg-amber-950/90 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-900"
            >
              {t.toShop}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShop();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-cyan-400/40 bg-cyan-950/90 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-900"
            >
              {t.shop}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenZooShop();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-pink-400/45 bg-pink-950/90 px-2.5 py-1.5 text-[11px] font-bold text-pink-200 transition hover:bg-pink-900"
            >
              {t.zoo}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDriveTrain();
              }}
              className={`cursor-pointer whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                hud.drivingTrain
                  ? 'border-sky-300 bg-sky-500 text-stone-950 hover:bg-sky-400'
                  : 'border-sky-400/45 bg-sky-950/90 text-sky-200 hover:bg-sky-900'
              }`}
            >
              {t.train}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCityJob();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-amber-400/50 bg-amber-950/90 px-2 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-900"
            >
              {t.cityJobBtn}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenElevators();
              }}
              className="cursor-pointer whitespace-nowrap rounded-lg border border-amber-400/35 bg-[#161411]/92 px-2 py-1.5 text-[11px] font-bold text-amber-300 transition hover:bg-stone-800"
            >
              {t.elevators}
            </button>
          </div>
        )}

        {/* Single Sleek Expand/Collapse Quick-Actions Row Icon Button */}
        <button
          type="button"
          tabIndex={-1}
          title={topActionsExpanded ? t.collapseMenu : t.expandMenu}
          aria-label={topActionsExpanded ? t.collapseMenu : t.expandMenu}
          aria-expanded={topActionsExpanded}
          onClick={(e) => {
            e.currentTarget.blur();
            setTopActionsExpanded((v) => !v);
          }}
          className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border shadow-lg transition ${
            topActionsExpanded
              ? 'border-amber-400 bg-amber-400 text-stone-950 hover:bg-amber-300'
              : 'border-white/20 bg-[#161411]/92 text-amber-300 hover:border-amber-400/70 hover:bg-stone-800'
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
            {topActionsExpanded ? (
              <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <>
                <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M19 6v12" strokeLinecap="round" />
              </>
            )}
          </svg>
        </button>

        {/* PC Controls Guide Lightbulb Button (desktop only, beside Settings) */}
        {!isTouchDevice && (
          <button
            type="button"
            tabIndex={-1}
            title={t.controlsGuideTitle}
            aria-label={t.controlsGuideTitle}
            onClick={(e) => {
              e.currentTarget.blur();
              setControlsOpen((v) => !v);
            }}
            className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border shadow-lg transition ${
              controlsOpen
                ? 'border-amber-300 bg-amber-500 text-stone-950'
                : 'border-amber-400/35 bg-[#161411]/92 text-amber-200 hover:border-amber-400 hover:bg-stone-800'
            }`}
          >
            <IconLightbulb className="h-5 w-5" />
          </button>
        )}

        {/* Live Flowing 24h Game Clock + Full Settings & Elevator Market Modal Button */}
        <button
          type="button"
          tabIndex={-1}
          title="Мультиплеєр"
          aria-label="Мультиплеєр"
          onClick={(e) => {
            e.currentTarget.blur();
            setMpOpen(true);
          }}
          className={`relative flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 shadow-lg transition ${
            mpSnapshot.room
              ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200 hover:bg-emerald-900'
              : 'border-white/15 bg-[#161411]/92 text-stone-200 hover:border-emerald-400/50 hover:text-white'
          }`}
        >
          <Users className="h-4 w-4" />
          {mpSnapshot.room && (
            <span className="font-mono-num text-[11px] font-bold text-emerald-300">
              {mpSnapshot.players.length}
            </span>
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          title={t.settingsTitle}
          aria-label={t.settings}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenSettings();
          }}
          className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-[#161411]/92 px-2.5 text-amber-200 shadow-lg transition hover:border-amber-400 hover:bg-stone-800"
        >
          <span className="font-mono-num text-xs font-extrabold text-amber-300">
            {formatGameClock(hud.gameTimeHours)}
          </span>
          <IconSettings className="h-4 w-4" />
        </button>

        <div className="rounded-lg border border-white/15 bg-[#161411]/92 px-3 py-1.5 text-right shadow-xl">
          <div className="font-mono-num text-xl font-bold leading-none text-emerald-400">
            {hud.money} ₴
          </div>
          <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-stone-300">
            {t.trips}: {hud.completedMissions}
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          title="Звук [M]"
          aria-label={muted ? 'Увімкнути звук [M]' : 'Вимкнути звук [M]'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#161411]/92 text-stone-200 shadow-lg transition hover:border-amber-400/50 hover:text-white"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M11 5 6 9H2v6h4l5 4V5Z" />
              <line x1="22" y1="9" x2="16" y2="15" strokeLinecap="round" />
              <line x1="16" y1="9" x2="22" y2="15" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M11 5 6 9H2v6h4l5 4V5Z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
              <path d="M19 5a9 9 0 0 1 0 14" strokeLinecap="round" />
            </svg>
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          title="Пауза [P]"
          aria-label="Пауза [P]"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#161411]/92 text-stone-200 shadow-lg transition hover:border-amber-400/50 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        </button>
      </div>

      {/* BOTTOM-RIGHT CLUSTER (or TOP-RIGHT below balance on phones so pedals NEVER overlap!): Speedometer & Telemetry */}
      <div
        className={`fixed right-[max(0.75rem,env(safe-area-inset-right))] text-right ${
          isTouchDevice ? 'top-[max(4.25rem,calc(env(safe-area-inset-top)+3.5rem))]' : 'bottom-3 md:bottom-4 md:right-4'
        }`}
      >
        <div
          className={`rounded-lg border border-white/15 bg-[#161411]/94 shadow-xl ${
            isTouchDevice ? 'min-w-[148px] px-3 py-1.5' : 'min-w-[178px] px-4 py-2.5'
          }`}
        >
          <div className="flex items-baseline justify-end gap-1.5">
            <span className="font-mono-num text-3xl font-extrabold leading-none text-white">
              {hud.drivingTrain ? hud.trainSpeedKmh : hud.speedKmh}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              {t.kmh}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-end gap-1.5 text-xs font-bold text-amber-300">
            <span>
              {hud.drivingTrain
                ? 'ТЕП70'
                : isOnFoot
                  ? t.onFootMode
                  : localizeEntityName(hud.activeVehicleName, language)}
            </span>
            {!hud.drivingTrain && !isOnFoot && hud.activeVehicleRented && (
              <span className="rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-cyan-300">
                Оренда
              </span>
            )}
          </div>
          {hud.drivingTrain ? (
            <>
              <div className="text-[11px] text-stone-300">
                Вагони:{' '}
                <span className={hud.trainCargo > 0 ? 'font-bold text-amber-300' : 'font-semibold text-white'}>
                  {hud.trainCargo > 0 ? 'Повні зерна (3 хопери)' : 'Порожні'}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-sky-300">
                Колія {hud.trainTrackIndex + 1}/4 ·{' '}
                {hud.trainAtStation
                  ? `Станція: ${hud.trainAtStation.label}`
                  : hud.trainNextJunction
                    ? `До «${hud.trainNextJunction.label}»: ${hud.trainNextJunction.distM} м`
                    : 'Піднесена 4-колійна магістраль'}
              </div>
            </>
          ) : !isOnFoot ? (
            <>
              <div className="text-[11px] text-stone-300">
                {t.cargoLabel}{' '}
                <span className="font-semibold text-white">
                  {t.cargoNames[hud.cargo] ?? CARGO_LABELS[hud.cargo]}
                </span>
                {hud.cargo !== 'none' && hud.cargoFillPct > 0 && (
                  <span
                    className={`ml-1.5 rounded px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold ${
                      hud.cargoFillPct >= 100
                        ? 'bg-emerald-400 text-stone-950'
                        : 'bg-amber-400/25 text-amber-200'
                    }`}
                  >
                    {hud.cargoFillPct}%{hud.cargoFillPct >= 100 ? ` ${t.trailerFullTag}` : ''}
                  </span>
                )}
              </div>
              {hud.attachedImplementName && (
                <div className="text-[11px] text-lime-300">
                  <span className="font-semibold">{localizeEntityName(hud.attachedImplementName, language)}</span>
                </div>
              )}
              <div className="mt-1.5 flex items-center justify-end gap-3 text-[10px] font-semibold">
                <span className={hud.activeVehicleFuel < 20 ? 'text-red-400' : 'text-emerald-300'}>
                  {t.fuel} <span className="font-mono-num">{hud.activeVehicleFuel}%</span>
                </span>
                <span className={hud.activeVehicleDirt > 60 ? 'text-amber-400' : 'text-sky-300'}>
                  {t.cleanliness} <span className="font-mono-num">{Math.max(0, 100 - hud.activeVehicleDirt)}%</span>
                </span>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* ERGONOMIC MOBILE TOUCH CONTROLS (Shown on phones / tablets / Android APK / ?mobile=1!) */}
      {isTouchDevice && (
        <>
          {/* Left Thumb: Quick Action Mini-Bar + Steering Pad (multi-touch pointer capture!) */}
          <div
            className="pointer-events-auto fixed bottom-3 left-3 z-20 flex touch-none select-none flex-col items-start gap-2"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="flex items-center gap-1.5">
              {!isOnFoot && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={t.lights}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleLights();
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-lg ${
                      ap.headlightsOn
                        ? 'border-amber-300 bg-amber-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/88 text-amber-200'
                    }`}
                  >
                    <IconHeadlights className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={t.horn}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onHorn();
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-[#161411]/88 text-white shadow-lg active:bg-amber-400 active:text-stone-950"
                  >
                    <IconHorn className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={t.cameraLabel}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetCameraMode(hud.cameraMode === 'thirdPerson' ? 'hood' : 'thirdPerson');
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-[#161411]/88 text-cyan-200 shadow-lg active:bg-cyan-400 active:text-stone-950"
                  >
                    <IconCamera className="h-5 w-5" />
                  </button>
                </>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label={t.switchAuto}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleVehicle();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-950/90 text-emerald-200 shadow-lg active:bg-emerald-400 active:text-stone-950"
              >
                <IconSwitchCar className="h-5 w-5" />
              </button>
              {!isOnFoot && hasDoors && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleBodyPart('doors');
                  }}
                  className={`flex h-9 px-2 items-center justify-center rounded-xl border text-[10px] font-black shadow-lg ${
                    bothDoorsOpen
                      ? 'border-emerald-300 bg-emerald-400 text-stone-950'
                      : 'border-white/25 bg-[#161411]/88 text-emerald-200'
                  }`}
                >
                  {t.doors}
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label={t.controlPanel}
                title={t.controlPanel}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActionsOpen((v) => !v);
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-lg ${
                  actionsOpen
                    ? 'border-amber-300 bg-amber-400 text-stone-950'
                    : 'border-white/25 bg-[#161411]/88 text-amber-200'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  <rect x="4" y="4" width="7" height="7" rx="1.5" />
                  <rect x="13" y="4" width="7" height="7" rx="1.5" />
                  <rect x="4" y="13" width="7" height="7" rx="1.5" />
                  <rect x="13" y="13" width="7" height="7" rx="1.5" />
                </svg>
              </button>
            </div>
            {actionsOpen && (
              <div className="pointer-events-auto flex max-w-[74vw] flex-wrap gap-1.5 rounded-xl border border-white/15 bg-[#141310]/95 p-2 shadow-2xl">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onEnterExitVehicle();
                  }}
                  className="flex h-10 items-center justify-center rounded-xl border border-emerald-400/60 bg-emerald-950/90 px-3 text-[11px] font-black text-emerald-200 shadow-lg active:bg-emerald-400 active:text-stone-950"
                >
                  {isOnFoot ? t.enter : t.exit}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetCameraMode(hud.cameraMode === 'thirdPerson' ? 'hood' : 'thirdPerson');
                  }}
                  className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                    hud.cameraMode === 'hood'
                      ? 'border-cyan-300 bg-cyan-400 text-stone-950'
                      : 'border-white/25 bg-[#161411]/90 text-cyan-200'
                  }`}
                >
                  {hud.cameraMode === 'thirdPerson' ? t.cam1st : t.cam3rd}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleGps();
                  }}
                  className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                    hud.gpsEnabled
                      ? 'border-sky-300 bg-sky-400 text-stone-950'
                      : 'border-white/25 bg-[#161411]/90 text-sky-200'
                  }`}
                >
                  {hud.gpsEnabled ? t.gpsOff : t.gpsOn}
                </button>
                {!isOnFoot && !hud.drivingTrain && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleHazards();
                    }}
                    className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                      ap.hazardsOn
                        ? 'border-rose-300 bg-rose-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/90 text-rose-200'
                    }`}
                  >
                    {t.hazards}
                  </button>
                )}
                {!isOnFoot && !hud.drivingTrain && (hud.canHitchImplementName || hud.attachedImplementId) && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleHitch();
                    }}
                    className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                      hud.attachedImplementId
                        ? 'border-lime-300 bg-lime-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/90 text-lime-200'
                    }`}
                  >
                    {hud.attachedImplementId ? t.unhitch : t.hitch}
                  </button>
                )}
                {!isOnFoot &&
                  hud.attachedImplementKind &&
                  [
                    'trailer_2pts4',
                    'semi_trailer_grain',
                    'semi_trailer_timber',
                    'semi_trailer_lowloader',
                    'livestock_trailer',
                    'bale_collector_square',
                    'bale_collector_round',
                  ].includes(hud.attachedImplementKind) && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleDump();
                      }}
                      className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                        hud.trailerDumping
                          ? 'border-amber-300 bg-amber-400 text-stone-950'
                          : 'border-white/25 bg-[#161411]/90 text-amber-200'
                      }`}
                    >
                      {hud.activeVehicleKind === 'zil130' || hud.activeVehicleKind === 'kamaz'
                        ? t.lowerBodyBtn
                        : t.unloadTrailerBtn}
                    </button>
                  )}
                {!isOnFoot &&
                  (hud.attachedImplementKind === 'seeder_sz36' ||
                    hud.attachedImplementKind === 'seeder_amazone_6m') && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleSeederDrop();
                      }}
                      className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                        hud.seederLowered
                          ? 'border-lime-300 bg-lime-400 text-stone-950'
                          : 'border-white/25 bg-[#161411]/90 text-lime-200'
                      }`}
                    >
                      {hud.seederLowered ? t.liftStop : t.dropStart}
                    </button>
                  )}
                {!isOnFoot && isCombine && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleSeederDrop();
                      }}
                      className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                        hud.combineHeaderActive
                          ? 'border-yellow-300 bg-yellow-400 text-stone-950'
                          : 'border-white/25 bg-[#161411]/90 text-yellow-200'
                      }`}
                    >
                      {hud.combineHeaderActive ? t.headerOff : t.headerOn}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleCombineAuger();
                      }}
                      className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                        hud.combineAugerOpen
                          ? 'border-amber-300 bg-amber-400 text-stone-950'
                          : 'border-white/25 bg-[#161411]/90 text-amber-200'
                      }`}
                    >
                      {hud.combineAugerOpen ? t.augerClose : t.augerOpen}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleCombineTransfer();
                      }}
                      className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                        hud.combineTransferring
                          ? 'border-amber-300 bg-amber-400 text-stone-950'
                          : 'border-white/25 bg-[#161411]/90 text-amber-200'
                      }`}
                    >
                      {hud.combineTransferring ? t.transferStop : t.transferStart}
                    </button>
                  </>
                )}
                {!isOnFoot && !hud.drivingTrain && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleHiredWorker();
                    }}
                    className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                      hud.activeVehicleHasWorker
                        ? 'border-emerald-300 bg-emerald-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/90 text-emerald-200'
                    }`}
                  >
                    {hud.activeVehicleHasWorker ? t.fireWorker : t.hireWorker}
                  </button>
                )}
                {!isOnFoot && hasHood && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleBodyPart('hood');
                    }}
                    className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                      ap.hoodOpen
                        ? 'border-sky-300 bg-sky-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/90 text-sky-200'
                    }`}
                  >
                    {hoodPartLabel}
                  </button>
                )}
                {!isOnFoot && hasRear && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleBodyPart('rear');
                    }}
                    className={`flex h-10 items-center justify-center rounded-xl border px-3 text-[11px] font-black shadow-lg ${
                      ap.rearOpen
                        ? 'border-orange-300 bg-orange-400 text-stone-950'
                        : 'border-white/25 bg-[#161411]/90 text-orange-200'
                    }`}
                  >
                    {rearPartLabel}
                  </button>
                )}
                {!isOnFoot && hasAnyBodyPart && !allOpen && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleBodyPart('all');
                    }}
                    className="flex h-10 items-center justify-center rounded-xl border border-white/25 bg-[#161411]/90 px-3 text-[11px] font-black text-stone-100 shadow-lg"
                  >
                    {t.allParts}
                  </button>
                )}
                {hud.drivingTrain && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSetTrainTrack((hud.trainTrackIndex + 3) % 4);
                      }}
                      className="flex h-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950/90 px-3 text-[11px] font-black text-sky-200 shadow-lg"
                    >
                      ⇤ {t.train}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSetTrainTrack((hud.trainTrackIndex + 1) % 4);
                      }}
                      className="flex h-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-950/90 px-3 text-[11px] font-black text-sky-200 shadow-lg"
                    >
                      {t.train} ⇥
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onTrainStationAction();
                      }}
                      className="flex h-10 items-center justify-center rounded-xl border border-sky-300 bg-sky-400 px-3 text-[11px] font-black text-stone-950 shadow-lg"
                    >
                      {t.stationAction}
                    </button>
                  </>
                )}
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Steer Left"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchInput({ steer: 1 });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onTouchInput({ steer: 0 });
                }}
                onPointerCancel={() => onTouchInput({ steer: 0 })}
                className="flex h-16 w-16 touch-none select-none items-center justify-center rounded-2xl border-2 border-white/30 bg-[#161411]/88 text-white shadow-2xl active:border-amber-400 active:bg-amber-500 active:text-stone-950"
              >
                <IconSteerLeft className="h-9 w-9" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Steer Right"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchInput({ steer: -1 });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onTouchInput({ steer: 0 });
                }}
                onPointerCancel={() => onTouchInput({ steer: 0 })}
                className="flex h-16 w-16 touch-none select-none items-center justify-center rounded-2xl border-2 border-white/30 bg-[#161411]/88 text-white shadow-2xl active:border-amber-400 active:bg-amber-500 active:text-stone-950"
              >
                <IconSteerRight className="h-9 w-9" />
              </button>
            </div>
          </div>

          {/* Right Thumb: Gas, Reverse & Handbrake Pedals (multi-touch pointer capture!) */}
          <div
            className="pointer-events-auto fixed bottom-3 right-3 z-20 flex touch-none select-none items-end gap-2"
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Handbrake"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onTouchInput({ handbrake: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onTouchInput({ handbrake: false });
              }}
              onPointerCancel={() => onTouchInput({ handbrake: false })}
              className="flex h-13 w-13 touch-none select-none items-center justify-center rounded-2xl border-2 border-rose-400/60 bg-rose-950/90 text-[11px] font-black text-rose-200 shadow-2xl active:bg-rose-500 active:text-white"
            >
              {isOnFoot ? 'RUN' : 'STOP'}
            </button>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Throttle Forward"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchInput({ throttle: 1 });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onTouchInput({ throttle: 0 });
                }}
                onPointerCancel={() => onTouchInput({ throttle: 0 })}
                className="flex h-16 w-15 touch-none select-none items-center justify-center rounded-2xl border-2 border-emerald-400/70 bg-emerald-950/90 text-2xl font-black text-emerald-200 shadow-2xl active:bg-emerald-400 active:text-stone-950"
              >
                ▲
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Reverse"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchInput({ throttle: -1 });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onTouchInput({ throttle: 0 });
                }}
                onPointerCancel={() => onTouchInput({ throttle: 0 })}
                className="flex h-12 w-15 touch-none select-none items-center justify-center rounded-2xl border-2 border-amber-400/60 bg-amber-950/90 text-xl font-black text-amber-200 shadow-2xl active:bg-amber-400 active:text-stone-950"
              >
                ▼
              </button>
            </div>
          </div>
        </>
      )}

      {/* PC CONTROLS GUIDE POPOVER (opened by Lightbulb icon beside Settings) */}
      {!isTouchDevice && controlsOpen && (
        <div className="pointer-events-auto fixed right-3 top-16 z-30 w-80 rounded-xl border border-amber-400/40 bg-[#141310]/96 p-3.5 text-stone-100 shadow-2xl">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <IconKeyboard className="h-4 w-4" />
              {t.controlsGuideTitle}
            </div>
            <button
              type="button"
              onClick={() => setControlsOpen(false)}
              className="cursor-pointer rounded p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2 text-[11px] leading-relaxed">
            <div className="rounded-lg border border-white/10 bg-black/30 p-2">
              <div className="font-bold text-emerald-300">{t.controlsSecDrive}</div>
              <div className="text-stone-200">{t.controlsDriveText}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/30 p-2">
              <div className="font-bold text-sky-300">{t.controlsSecFarm}</div>
              <div className="text-stone-200">{t.controlsFarmText}</div>
            </div>
            <div className="rounded-lg border border-amber-400/25 bg-amber-950/20 p-2">
              <div className="font-bold text-amber-300">{t.controlsSecCrane}</div>
              <div className="text-stone-200">{t.controlsCraneText}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/30 p-2">
              <div className="font-bold text-stone-300">{t.controlsSecOther}</div>
              <div className="text-stone-200">{t.controlsOtherText}</div>
            </div>
          </div>
        </div>
      )}

      {/* FORESTRY CRANE MANIPULATOR BUTTON & TOGGLEABLE 2D JOYSTICK (MOBILE ONLY) */}
      {!isOnFoot && isTouchDevice && isForestryMachine && onCraneInput && (
        <div className="pointer-events-auto fixed bottom-36 right-20 z-20 flex flex-col items-end gap-2">
          {cranePadOpen && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-amber-400/50 bg-[#141310]/94 p-3 shadow-2xl">
              <div
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
                  const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
                  setCraneKnob({ x: nx, y: ny });
                  onCraneInput({ yaw: -nx, boom: -ny });
                }}
                onPointerMove={(e) => {
                  if (!e.buttons) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
                  const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
                  setCraneKnob({ x: nx, y: ny });
                  onCraneInput({ yaw: -nx, boom: -ny });
                }}
                onPointerUp={() => {
                  setCraneKnob({ x: 0, y: 0 });
                  onCraneInput({ yaw: 0, boom: 0 });
                }}
                onPointerCancel={() => {
                  setCraneKnob({ x: 0, y: 0 });
                  onCraneInput({ yaw: 0, boom: 0 });
                }}
                className="relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-amber-300/60 bg-black/50"
              >
                <div
                  style={{ transform: `translate(${craneKnob.x * 34}px, ${craneKnob.y * 34}px)` }}
                  className="h-11 w-11 rounded-full border-2 border-amber-200 bg-amber-500/85 shadow-lg"
                />
              </div>
              <div className="flex w-full gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onCraneInput({ stick: 1 }); }}
                  onPointerUp={() => onCraneInput({ stick: 0 })}
                  onPointerCancel={() => onCraneInput({ stick: 0 })}
                  className="flex-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-xs font-extrabold text-white active:bg-amber-500 active:text-stone-950"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onCraneInput({ stick: -1 }); }}
                  onPointerUp={() => onCraneInput({ stick: 0 })}
                  onPointerCancel={() => onCraneInput({ stick: 0 })}
                  className="flex-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-xs font-extrabold text-white active:bg-amber-500 active:text-stone-950"
                >
                  ▼
                </button>
              </div>
              <button
                type="button"
                onClick={() => onCraneInput({ action: true })}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-stone-950 transition hover:bg-amber-400"
              >
                {hud.activeVehicleKind === 'forestry_harvester' ? (
                  <>
                    <IconSaw className="h-3.5 w-3.5" /> {t.craneCutBtn}
                  </>
                ) : (
                  <>
                    <IconLog className="h-3.5 w-3.5" /> {t.craneGrabBtn}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onCraneInput({ reset: true })}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-stone-200 hover:bg-white/20"
              >
                <IconRefresh className="h-3 w-3" /> {t.craneFoldBtn}
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCranePadOpen((v) => !v)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold shadow-xl transition ${
                cranePadOpen
                  ? 'border-amber-300 bg-amber-500 text-stone-950'
                  : 'border-amber-400/60 bg-[#171512]/90 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              <IconCrane className="h-4 w-4" /> {t.craneBtn}
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER STACK: Contextual Action Pills + Closeable Control/Color Panel */}
      <div
        className={`pointer-events-none fixed left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 ${
          isTouchDevice ? 'bottom-[max(0.5rem,env(safe-area-inset-bottom))] max-w-[46vw]' : 'bottom-3'
        }`}
      >
        {/* Station / Service Pills: Car Wash, Gas Station, Hitching & Implement Actions */}
        {!isOnFoot && (hud.nearCarWash || hud.nearFuelStation) && (
          <div className="animate-gta-prompt pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            {hud.nearCarWash && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onWashVehicle();
                }}
                className="cursor-pointer rounded-xl border border-sky-400/70 bg-[#0d1c27]/95 px-4 py-2 text-xs font-extrabold text-sky-100 shadow-2xl transition hover:bg-sky-900"
              >
                {t.washPrompt}
              </button>
            )}
            {hud.nearFuelStation && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRefuelVehicle();
                }}
                className="cursor-pointer rounded-xl border border-red-400/70 bg-[#261111]/95 px-4 py-2 text-xs font-extrabold text-red-100 shadow-2xl transition hover:bg-red-900"
              >
                {t.fuelPrompt}
              </button>
            )}
          </div>
        )}

        {/* Contextual Zoo Shop Prompt */}
        {hud.nearZooShop && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenZooShop();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-pink-400/75 bg-[#23101d]/95 px-4 py-2 text-xs font-extrabold text-pink-100 shadow-2xl transition hover:bg-pink-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-pink-400 text-xs font-black text-stone-950">
              Z
            </span>
            <span>{t.zooPrompt}</span>
          </button>
        )}

        {/* Contextual Bale & Silage Intake Depot Prompt */}
        {!isOnFoot && hud.nearBaleDepot && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onDeliverBalesDepot();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-yellow-400/80 bg-[#231c0a]/95 px-4 py-2 text-xs font-extrabold text-yellow-100 shadow-2xl transition hover:bg-yellow-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-yellow-400 text-xs font-black text-stone-950">
              X
            </span>
            <span>
              {hud.cargo === 'hay' || hud.cargo === 'silage' || hud.cargo === 'straw_bales'
                ? `${t.baleDepotSell} (${t.cargoNames[hud.cargo] ?? CARGO_LABELS[hud.cargo]})`
                : t.baleDepotInfo}
            </span>
          </button>
        )}

        {/* Train Station Loading / Selling Prompt when driving the Freight Train */}
        {hud.drivingTrain && hud.trainAtStation && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTrainStationAction();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-sky-400/80 bg-[#0b1b29]/95 px-4 py-2 text-xs font-extrabold text-sky-100 shadow-2xl transition hover:bg-sky-900"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-400 text-xs font-black text-stone-950">
              X
            </span>
            <span>
              {hud.trainCargo === 0
                ? `${t.trainLoadPrompt} (${hud.trainAtStation.label})`
                : `${t.trainSellPrompt} (${hud.trainAtStation.label})`}
            </span>
          </button>
        )}

        {/* Near Freight Train Boarding Prompt */}
        {!hud.drivingTrain && hud.nearTrain && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDriveTrain();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-sky-400/80 bg-[#0b1b29]/95 px-4 py-2 text-xs font-extrabold text-sky-100 shadow-2xl transition hover:bg-sky-900"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-400 text-xs font-black text-stone-950">
              J
            </span>
            <span>{t.trainBoardPrompt}</span>
          </button>
        )}

        {/* Contextual Dairy Milk Station Prompt */}
        {!hud.drivingTrain && !isOnFoot && hud.nearDairyStation && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onDeliverSpecialStation();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-sky-200/80 bg-[#10202b]/95 px-4 py-2 text-xs font-extrabold text-white shadow-2xl transition hover:bg-sky-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white text-xs font-black text-sky-950">
              X
            </span>
            <span>{t.dairyPrompt}</span>
          </button>
        )}

        {/* Contextual Manure / Organic Fertilizer Intake Station Prompt */}
        {!hud.drivingTrain && !isOnFoot && hud.nearManureStation && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onDeliverSpecialStation();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-500/80 bg-[#23170b]/95 px-4 py-2 text-xs font-extrabold text-amber-100 shadow-2xl transition hover:bg-amber-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-400 text-xs font-black text-stone-950">
              X
            </span>
            <span>{t.manurePrompt}</span>
          </button>
        )}

        {/* On-Foot Tree Planting, Watering, Fertilizing & Harvesting Bar (when standing on earth/grass!) */}
        {isOnFoot && (hud.canPlantTreeHere || hud.nearPlantedTree) && (
          <div className="animate-gta-prompt pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-400/70 bg-[#0d1f14]/95 px-3.5 py-2 text-xs font-bold text-emerald-100 shadow-2xl">
            {hud.nearPlantedTree ? (
              <>
                <span className="text-emerald-300">
                  {hud.nearPlantedTree.mature
                    ? `${t.treeReadyLabel}`
                    : `${t.treeGrowingLabel} ${hud.nearPlantedTree.growthPct}%`}
                </span>
                {!hud.nearPlantedTree.mature && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onWaterTree();
                      }}
                      className="cursor-pointer rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 transition hover:bg-sky-400"
                    >
                      {t.waterTreeBtn}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onFertilizeTree();
                      }}
                      className="cursor-pointer rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 transition hover:bg-amber-300"
                    >
                      {t.fertilizeTreeBtn}
                    </button>
                  </>
                )}
                {hud.nearPlantedTree.mature && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onHarvestTree();
                    }}
                    className="cursor-pointer rounded-lg bg-emerald-400 px-3 py-1 text-[11px] font-extrabold text-stone-950 transition hover:bg-emerald-300"
                  >
                    {t.harvestTreeBtn}
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPlantTree();
                }}
                className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-stone-950 transition hover:bg-emerald-400"
              >
                {t.plantTreeBtn}
              </button>
            )}
          </div>
        )}

        {/* Contextual Water Tower Station Prompt */}
        {!hud.drivingTrain && !isOnFoot && hud.nearWaterStation && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onDeliverSpecialStation();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-cyan-400/80 bg-[#0b1f29]/95 px-4 py-2 text-xs font-extrabold text-cyan-100 shadow-2xl transition hover:bg-cyan-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-400 text-xs font-black text-stone-950">
              X
            </span>
            <span>{t.waterPrompt}</span>
          </button>
        )}

        {/* Contextual Livestock Feed / Water / Milk / Manure / Animal Unload Prompt */}
        {!hud.drivingTrain && !isOnFoot && hud.nearLivestockFeed && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onDeliverLivestockFeed();
            }}
            className={`animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-2 text-xs font-extrabold shadow-2xl transition ${
              hud.cargo !== 'none' ||
              hud.attachedImplementKind === 'tanker_milk' ||
              hud.attachedImplementKind === 'tanker_manure'
                ? 'border-amber-400/80 bg-[#23190b]/95 text-amber-100 hover:bg-amber-900/90'
                : 'border-white/25 bg-[#181614]/92 text-stone-200 hover:bg-stone-800'
            }`}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-400 text-xs font-black text-stone-950">
              X
            </span>
            <div className="text-left leading-tight">
              <div>
                {hud.nearLivestockFeed.label} · {t.livestockFeedPrompt}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-stone-300">
                {hud.livestockCare.cowsMilkReady + hud.livestockCare.sheepMilkReady} · {' '}
                {hud.livestockCare.manureReady} · {hud.livestockCare.waterLevel}%
              </div>
            </div>
          </button>
        )}

        {/* Contextual Field Purchase Prompt when near/on an unowned NPC field */}
        {hud.nearUnownedField && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onBuyField(hud.nearUnownedField?.id);
            }}
            className={`animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-2 text-xs font-extrabold shadow-2xl transition ${
              hud.money >= hud.nearUnownedField.price
                ? 'border-emerald-400/75 bg-[#0e2015]/95 text-emerald-100 hover:bg-emerald-900/90'
                : 'border-amber-400/65 bg-[#21190c]/95 text-amber-100 hover:bg-amber-950/90'
            }`}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-400 text-xs font-black text-stone-950">
              U
            </span>
            <span>
              {t.buyFieldPrompt} «{hud.nearUnownedField.label}» · {hud.nearUnownedField.price} ₴
            </span>
          </button>
        )}

        {/* Contextual Shop Dealership Location Prompt when standing/driving in the Shop compound */}
        {hud.nearShop && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenShop();
            }}
            className="animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-cyan-400/70 bg-[#0b1f27]/95 px-4 py-2 text-xs font-extrabold text-cyan-100 shadow-2xl transition hover:bg-cyan-900/90"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-400 text-xs font-black text-stone-950">
              B
            </span>
            <span>{t.shopPrompt}</span>
          </button>
        )}

        {/* Own Storage Silo Quick Controls (ALL 8 Crops!) */}
        {!hud.drivingTrain && !isOnFoot && hud.nearStorageSilo && (
          <div className="animate-gta-prompt pointer-events-auto flex max-w-2xl flex-wrap items-center justify-center gap-1.5 rounded-xl border border-yellow-400/60 bg-[#1a160c]/95 px-3 py-2 text-xs shadow-2xl">
            <span className="font-bold text-yellow-300">{t.siloTitle}:</span>
            {(
              ['grain', 'corn', 'sunflower', 'barley', 'rapeseed', 'soybeans', 'hay', 'silage'] as const
            ).includes(hud.cargo as StorageCropKey) && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStoreCargo();
                }}
                className="cursor-pointer rounded bg-emerald-500 px-2.5 py-1 font-bold text-stone-950 transition hover:bg-emerald-400"
              >
                {t.siloStoreBtn}
              </button>
            )}
            {hud.cargo === 'none' &&
              (
                ['grain', 'corn', 'sunflower', 'barley', 'rapeseed', 'soybeans', 'hay', 'silage'] as const
              ).map((cropKey) => {
                const count = hud.farmStorage[cropKey] ?? 0;
                if (count <= 0) return null;
                return (
                  <button
                    key={cropKey}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onWithdrawCargo(cropKey);
                    }}
                    className="cursor-pointer rounded bg-amber-400 px-2 py-1 font-bold text-stone-950 transition hover:bg-amber-300"
                  >
                    {t.cargoNames[cropKey] ?? cropKey} ({count})
                  </button>
                );
              })}
          </div>
        )}

        {/* Animated Contextual GTA Boarding Prompt (cleanly stacked ABOVE the bottom control bar) */}
        {isOnFoot && hud.nearVehicleId && hud.nearVehicleName && (
          <button
            key={hud.nearVehicleId}
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onEnterExitVehicle();
            }}
            className={`animate-gta-prompt pointer-events-auto flex cursor-pointer items-center gap-3 whitespace-nowrap rounded-xl border px-4 py-2 shadow-2xl transition hover:brightness-110 ${
              hud.nearVehicleIsMoving
                ? 'border-amber-400/65 bg-[#1d170f]/95 text-amber-100'
                : 'border-emerald-400/65 bg-[#101c16]/95 text-emerald-50'
            }`}
          >
            <span
              className={`animate-gta-keycap flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-black ${
                hud.nearVehicleIsMoving
                  ? 'border-amber-300 bg-amber-400 text-stone-950'
                  : 'border-emerald-300 bg-emerald-400 text-stone-950'
              }`}
            >
              E
            </span>
            <div className="text-left leading-tight">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                {hud.nearVehicleIsMoving ? (
                  <span className="text-amber-300">{t.hijackPrompt}</span>
                ) : (
                  t.boardPrompt
                )}
              </div>
              <div className="text-sm font-extrabold text-white">
                {localizeEntityName(hud.nearVehicleName, language)}
              </div>
            </div>
          </button>
        )}

        {/* CLOSEABLE BOTTOM CONTROL & COLOR PANEL (with INTEGRATED Tractor Implement Controls!) */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/94 px-3 py-2 shadow-2xl">
          {collapsed ? (
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCollapse();
                }}
                className="cursor-pointer rounded bg-white/10 px-2.5 py-1 font-bold text-stone-200 transition hover:bg-white/20"
              >
                {t.controlPanel}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEnterExitVehicle();
                }}
                className="cursor-pointer rounded bg-amber-500 px-2.5 py-1 font-bold text-stone-950 transition hover:bg-amber-400"
              >
                {isOnFoot ? t.enter : t.exit}
              </button>
              {!isOnFoot && !hud.drivingTrain && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleHiredWorker();
                  }}
                  className={`cursor-pointer rounded px-2.5 py-1 font-extrabold transition ${
                    hud.activeVehicleHasWorker
                      ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                      : 'bg-indigo-500 text-white hover:bg-indigo-400'
                  }`}
                >
                  {hud.activeVehicleHasWorker ? t.fireWorker : t.hireWorker}
                </button>
              )}
              {!isOnFoot && (hud.canHitchImplementName || hud.attachedImplementId) && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleHitch();
                  }}
                  className="cursor-pointer rounded bg-lime-400 px-2.5 py-1 font-bold text-stone-950 transition hover:bg-lime-300"
                >
                  {hud.attachedImplementId ? t.unhitch : t.hitch}
                </button>
              )}
              {!isOnFoot && isCombine && (
                <>
                  {(hud.activeVehicleKind === 'combine' ||
                    hud.attachedImplementKind === 'header_grain_7m' ||
                    hud.attachedImplementKind === 'header_corn_8row') && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleSeederDrop();
                      }}
                      className={`cursor-pointer rounded px-2.5 py-1 font-extrabold transition ${
                        hud.combineHeaderActive
                          ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                          : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                      }`}
                    >
                      {hud.combineHeaderActive ? t.headerOff : t.headerOn}
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleCombineAuger();
                    }}
                    className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                      hud.combineAugerOpen
                        ? 'bg-sky-400 text-stone-950 hover:bg-sky-300'
                        : 'bg-white/15 text-stone-100 hover:bg-white/25'
                    }`}
                  >
                    {hud.combineAugerOpen ? t.augerClose : t.augerOpen}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleCombineTransfer();
                    }}
                    className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                      hud.combineTransferring
                        ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                        : 'bg-amber-500/85 text-stone-950 hover:bg-amber-400'
                    }`}
                  >
                    {hud.combineTransferring ? t.transferStop : t.transferStart}
                  </button>
                  <span className="font-mono-num rounded bg-black/50 px-2 py-1 text-[11px] font-extrabold text-amber-300">
                    {t.bunker} {hud.combineTankFill}%
                  </span>
                  {hud.combineTargetTrailerName && (
                    <span
                      className={`font-mono-num rounded px-2 py-1 text-[11px] font-extrabold ${
                        hud.combineTargetTrailerFill >= 100
                          ? 'bg-emerald-400 text-stone-950'
                          : 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                      }`}
                    >
                      {localizeEntityName(hud.combineTargetTrailerName, language)}: {hud.combineTargetTrailerFill}%
                      {hud.combineTargetTrailerFill >= 100 ? ` · ${t.trailerFullTag}` : ''}
                    </span>
                  )}
                </>
              )}
              {!isOnFoot &&
                hud.attachedImplementKind &&
                [
                  'seeder_sz36',
                  'seeder_amazone_6m',
                  'plow_5furrow',
                  'cultivator_kps4',
                  'cultivator_wide_8m',
                  'baler_square_wheat',
                  'baler_round_silage',
                  'bale_collector_square',
                  'bale_collector_round',
                ].includes(hud.attachedImplementKind) && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleSeederDrop();
                    }}
                    className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                      hud.seederLowered ? 'bg-emerald-400 text-stone-950' : 'bg-white/15 text-stone-100'
                    }`}
                  >
                    {hud.seederLowered ? t.liftStop : t.dropStart}
                  </button>
                )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                {/* Enter / Exit Vehicle [E] */}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onEnterExitVehicle();
                  }}
                  className="cursor-pointer rounded bg-amber-500 px-2.5 py-1 font-bold text-stone-950 transition hover:bg-amber-400"
                >
                  {isOnFoot ? t.enter : t.exit}
                </button>

                <span className="h-4 w-px bg-white/15" />

                {/* Camera Modes [C]: 3rd-Person 360° vs True 1st-Person Character Eye View for EVERYTHING */}
                {(
                  [
                    ['thirdPerson', t.cam3rd],
                    ['hood', t.cam1st],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetCameraMode(mode);
                    }}
                    className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                      hud.cameraMode === mode
                        ? 'bg-amber-500 font-bold text-stone-950'
                        : 'bg-white/10 text-stone-300 hover:bg-white/20'
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <span className="h-4 w-px bg-white/15" />

                {/* GPS Map Navigator ON/OFF Toggle */}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleGps();
                  }}
                  className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                    hud.gpsEnabled
                      ? 'bg-cyan-400 text-stone-950 hover:bg-cyan-300'
                      : 'bg-white/10 text-stone-300 hover:bg-white/20'
                  }`}
                >
                  {hud.gpsEnabled ? t.gpsOn : t.gpsOff}
                </button>

                {/* Hired AI Worker ("Найманець [Y]") — Works field OR auto-delivers grain to elevator! */}
                {!isOnFoot && !hud.drivingTrain && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleHiredWorker();
                    }}
                    className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                      hud.activeVehicleHasWorker
                        ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                        : 'bg-indigo-500/80 text-white hover:bg-indigo-400'
                    }`}
                  >
                    {hud.activeVehicleHasWorker ? t.fireWorker : t.hireWorker}
                  </button>
                )}

                <span className="h-4 w-px bg-white/15" />

                {/* Settings shortcut */}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenSettings();
                  }}
                  className="cursor-pointer rounded bg-white/10 px-2.5 py-1 font-medium text-amber-200 transition hover:bg-white/20"
                >
                  {t.timeAndColor}
                </button>

                <span className="h-4 w-px bg-white/15" />

                <button
                  type="button"
                  tabIndex={-1}
                  title={t.closePanel}
                  aria-label={t.closePanel}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleCollapse();
                  }}
                  className="cursor-pointer rounded border border-red-400/35 bg-red-950/60 px-2.5 py-1 font-bold text-red-200 transition hover:bg-red-900/80"
                >
                  {t.closePanel}
                </button>
              </div>

              {hud.drivingTrain ? (
                <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-sky-400/30 pt-1.5 text-[11px] text-sky-100">
                  <span className="font-bold text-sky-300">{t.trainSwitchLabel}</span>
                  {(
                    [
                      ['left', t.trainLeft],
                      ['straight', t.trainStraight],
                      ['right', t.trainRight],
                    ] as const
                  ).map(([pref, label]) => (
                    <button
                      key={pref}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onCycleTrainSwitch(pref);
                      }}
                      className={`cursor-pointer rounded px-2 py-0.5 font-bold transition ${
                        hud.trainSwitchPref === pref
                          ? 'bg-amber-400 text-stone-950'
                          : 'bg-white/10 text-stone-200 hover:bg-white/20'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <span className="h-4 w-px bg-white/15" />
                  <span className="font-bold text-emerald-300">Колія [A/D]:</span>
                  {[0, 1, 2, 3].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSetTrainTrack(idx);
                      }}
                      className={`cursor-pointer rounded px-1.5 py-0.5 font-bold transition ${
                        hud.trainTrackIndex === idx
                          ? 'bg-sky-400 text-stone-950'
                          : 'bg-white/10 text-stone-200 hover:bg-white/20'
                      }`}
                    >
                      №{idx + 1}
                    </button>
                  ))}
                  <span className="text-[10px] text-stone-300">· W/S — Тяга · [X] Елеватор</span>
                </div>
              ) : !isOnFoot ? (
                <>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-white/10 pt-1.5 text-[11px]">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleLights();
                      }}
                      className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                        ap.headlightsOn
                          ? 'bg-amber-400 font-bold text-stone-950'
                          : 'bg-white/10 text-stone-300 hover:bg-white/20'
                      }`}
                    >
                      {t.lights}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleHazards();
                      }}
                      className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                        ap.hazardsOn
                          ? 'bg-orange-500 font-bold text-stone-950'
                          : 'bg-white/10 text-stone-300 hover:bg-white/20'
                      }`}
                    >
                      {t.hazards}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onHorn();
                      }}
                      className="cursor-pointer rounded bg-white/10 px-2 py-1 font-medium text-stone-300 transition hover:bg-white/20"
                    >
                      {t.horn}
                    </button>

                    {hasAnyBodyPart && (
                      <>
                        <span className="h-4 w-px bg-white/15" />

                        {hasDoors && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onToggleBodyPart('doors');
                            }}
                            className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                              bothDoorsOpen
                                ? 'bg-emerald-500 font-bold text-stone-950'
                                : 'bg-white/10 text-stone-300 hover:bg-white/20'
                            }`}
                          >
                            {t.doors}
                          </button>
                        )}
                        {hasHood && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onToggleBodyPart('hood');
                            }}
                            className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                              ap.hoodOpen
                                ? 'bg-emerald-500 font-bold text-stone-950'
                                : 'bg-white/10 text-stone-300 hover:bg-white/20'
                            }`}
                          >
                            {hoodPartLabel}
                          </button>
                        )}
                        {hasRear && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onToggleBodyPart('rear');
                            }}
                            className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                              ap.rearOpen
                                ? 'bg-emerald-500 font-bold text-stone-950'
                                : 'bg-white/10 text-stone-300 hover:bg-white/20'
                            }`}
                          >
                            {rearPartLabel}
                          </button>
                        )}
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onToggleBodyPart('all');
                          }}
                          className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                            allOpen
                              ? 'bg-emerald-400 font-bold text-stone-950'
                              : 'bg-white/10 text-stone-300 hover:bg-white/20'
                          }`}
                        >
                          {t.allParts}
                        </button>
                      </>
                    )}
                  </div>

                  {/* FULL COMBINE HARVESTER CONTROL BAR (ALL 3 COMBINES: Header [V], Unloading Auger [O], Transfer [X] & Tank Gauge!) */}
                  {isCombine && (
                    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-lime-400/25 pt-1.5 text-[11px]">
                      {/* Live Grain Tank Fill Progress Bar */}
                      <div className="flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-black/45 px-2 py-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200">
                          {t.bunker}
                        </span>
                        <div className="h-2.5 w-20 overflow-hidden rounded-full bg-stone-800">
                          <div
                            className={`h-full transition-all duration-200 ${
                              hud.combineTankFill >= 90
                                ? 'bg-rose-500'
                                : hud.combineTankFill >= 50
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, hud.combineTankFill))}%` }}
                          />
                        </div>
                        <span className="font-mono-num min-w-[30px] text-right text-[11px] font-black text-amber-300">
                          {hud.combineTankFill}%
                        </span>
                      </div>

                      {(hud.activeVehicleKind === 'combine' ||
                        hud.attachedImplementKind === 'header_grain_7m' ||
                        hud.attachedImplementKind === 'header_corn_8row') && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onToggleSeederDrop();
                          }}
                          className={`cursor-pointer rounded px-2.5 py-1 font-extrabold transition ${
                            hud.combineHeaderActive
                              ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                              : 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                          }`}
                        >
                          {hud.combineHeaderActive ? t.headerOff : t.headerOn}
                        </button>
                      )}

                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleCombineAuger();
                        }}
                        className={`cursor-pointer rounded px-2.5 py-1 font-extrabold transition ${
                          hud.combineAugerOpen
                            ? 'bg-sky-400 text-stone-950 hover:bg-sky-300'
                            : 'bg-white/15 text-stone-100 hover:bg-white/25'
                        }`}
                      >
                        {hud.combineAugerOpen ? t.augerClose : t.augerOpen}
                      </button>

                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleCombineTransfer();
                        }}
                        className={`cursor-pointer rounded px-2.5 py-1 font-extrabold transition ${
                          hud.combineTransferring
                            ? 'bg-emerald-400 text-stone-950 hover:bg-emerald-300'
                            : hud.combineAugerOpen && hud.combineTankFill > 0
                              ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                              : 'bg-white/10 text-stone-300 hover:bg-white/20'
                        }`}
                      >
                        {hud.combineTransferring ? t.transferStop : t.transferStart}
                      </button>

                      {hud.combineTargetTrailerName && (
                        <span
                          className={`font-mono-num rounded px-2 py-1 text-[11px] font-extrabold ${
                            hud.combineTargetTrailerFill >= 100
                              ? 'bg-emerald-400 text-stone-950'
                              : 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                          }`}
                        >
                          {localizeEntityName(hud.combineTargetTrailerName, language)}: {hud.combineTargetTrailerFill}%
                          {hud.combineTargetTrailerFill >= 100 ? ` · ${t.trailerFullTag}` : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {/* INTEGRATED IMPLEMENT / HEADER / TANKER / SEMI-TRAILER CONTROLS INSIDE VEHICLE PANEL */}
                  {(canHitchVehicles && (hud.canHitchImplementName || hud.attachedImplementId)) && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-lime-400/25 pt-1.5 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-lime-300">
                        {t.implementLabel}
                      </span>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleHitch();
                        }}
                        className="cursor-pointer rounded bg-lime-400 px-2.5 py-1 font-extrabold text-stone-950 transition hover:bg-lime-300"
                      >
                        {hud.attachedImplementId ? t.unhitch : t.hitch}
                      </button>

                      {(hud.attachedImplementKind === 'trailer_2pts4' ||
                        hud.attachedImplementKind === 'semi_trailer_grain' ||
                        hud.attachedImplementKind === 'semi_trailer_timber' ||
                        hud.attachedImplementKind === 'semi_trailer_lowloader' ||
                        hud.attachedImplementKind === 'livestock_trailer' ||
                        hud.attachedImplementKind === 'baler_round_silage' ||
                        hud.attachedImplementKind === 'bale_collector_square' ||
                        hud.attachedImplementKind === 'bale_collector_round' ||
                        hud.attachedImplementKind === 'tanker_water' ||
                        hud.attachedImplementKind === 'tanker_manure' ||
                        hud.attachedImplementKind === 'tanker_milk') && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onToggleDump();
                          }}
                          className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                            hud.trailerDumping
                              ? 'bg-amber-400 text-stone-950'
                              : 'bg-white/15 text-stone-100 hover:bg-white/25'
                          }`}
                        >
                          {hud.attachedImplementKind === 'livestock_trailer' ||
                          hud.attachedImplementKind === 'semi_trailer_lowloader'
                            ? hud.trailerDumping
                              ? t.rampCloseBtn
                              : t.rampOpenBtn
                            : hud.attachedImplementKind === 'semi_trailer_timber'
                              ? t.timberActionBtn
                              : hud.attachedImplementKind === 'bale_collector_square' ||
                                  hud.attachedImplementKind === 'bale_collector_round' ||
                                  hud.attachedImplementKind === 'baler_round_silage'
                                ? hud.trailerDumping
                                  ? t.lowerBodyBtn
                                  : t.baleUnloadBtn
                                : hud.attachedImplementKind === 'tanker_water' ||
                                    hud.attachedImplementKind === 'tanker_manure' ||
                                    hud.attachedImplementKind === 'tanker_milk'
                                  ? hud.trailerDumping
                                    ? t.valveCloseBtn
                                    : t.valveOpenBtn
                                  : hud.trailerDumping
                                    ? t.lowerBodyBtn
                                    : t.unloadTrailerBtn}
                        </button>
                      )}

                      {hud.attachedImplementKind &&
                        [
                          'seeder_sz36',
                          'seeder_amazone_6m',
                          'plow_5furrow',
                          'cultivator_kps4',
                          'cultivator_wide_8m',
                          'baler_square_wheat',
                          'baler_round_silage',
                          'bale_collector_square',
                          'bale_collector_round',
                          'header_grain_7m',
                          'header_corn_8row',
                        ].includes(hud.attachedImplementKind) && (
                          <>
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={(e) => {
                                e.currentTarget.blur();
                                onToggleSeederDrop();
                              }}
                              className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                                hud.seederLowered
                                  ? 'bg-emerald-400 text-stone-950'
                                  : 'bg-white/15 text-stone-100 hover:bg-white/25'
                              }`}
                            >
                              {hud.seederLowered
                                ? t.liftStop
                                : `${
                                    hud.attachedImplementKind === 'plow_5furrow'
                                      ? t.plowAction
                                      : hud.attachedImplementKind === 'cultivator_kps4' ||
                                          hud.attachedImplementKind === 'cultivator_wide_8m'
                                        ? t.cultivateAction
                                        : hud.attachedImplementKind === 'baler_square_wheat'
                                          ? t.baleWheatAction
                                          : hud.attachedImplementKind === 'baler_round_silage'
                                            ? t.baleSilageAction
                                            : hud.attachedImplementKind === 'bale_collector_square' ||
                                                hud.attachedImplementKind === 'bale_collector_round'
                                              ? t.collectBalesAction
                                              : hud.attachedImplementKind === 'header_grain_7m' ||
                                                  hud.attachedImplementKind === 'header_corn_8row'
                                                ? t.lowerHeaderAction
                                                : t.seedAction
                                  } [V]`}
                            </button>
                            {(hud.attachedImplementKind === 'seeder_sz36' ||
                              hud.attachedImplementKind === 'seeder_amazone_6m') && (
                              <>
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={(e) => {
                                    e.currentTarget.blur();
                                    onToggleSeederLid();
                                  }}
                                  className={`cursor-pointer rounded px-2.5 py-1 font-bold transition ${
                                    hud.seederLidOpen
                                      ? 'bg-amber-400 text-stone-950'
                                      : 'bg-white/15 text-stone-100 hover:bg-white/25'
                                  }`}
                                >
                                  {hud.seederLidOpen ? t.hatchCloseBtn : t.hatchOpenBtn}
                                </button>
                                <span className="h-4 w-px bg-white/15" />
                                <span className="text-[10px] font-bold text-amber-200">{t.seedsLabel}</span>
                                {CROP_CATALOG.map((crop) => (
                                  <button
                                    key={crop.id}
                                    type="button"
                                    tabIndex={-1}
                                    onClick={(e) => {
                                      e.currentTarget.blur();
                                      onSelectSeederCrop(crop.id);
                                    }}
                                    className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                                      hud.seederCrop === crop.id
                                        ? 'bg-lime-400 text-stone-950'
                                        : 'bg-white/10 text-stone-200 hover:bg-white/20'
                                    }`}
                                  >
                                    {(t.cargoNames[crop.id] ?? crop.label).slice(0, 5)}
                                  </button>
                                ))}
                              </>
                            )}
                          </>
                        )}
                    </div>
                  )}

                  {/* FORESTRY HARVESTER & FORWARDER ACTION BAR */}
                  {(hud.activeVehicleKind === 'forestry_harvester' ||
                    hud.activeVehicleKind === 'forestry_forwarder') && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-emerald-400/25 pt-1.5 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-emerald-300">
                        {t.forestryLabel}
                      </span>
                      {hud.activeVehicleKind === 'forestry_harvester' ? (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onToggleSeederDrop();
                          }}
                          className="cursor-pointer rounded bg-emerald-400 px-2.5 py-1 font-extrabold text-stone-950 transition hover:bg-emerald-300"
                        >
                          {t.cutTree}
                        </button>
                      ) : (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onToggleDump();
                          }}
                          className="cursor-pointer rounded bg-amber-400 px-2.5 py-1 font-extrabold text-stone-950 transition hover:bg-amber-300"
                        >
                          {hud.cargo === 'timber' ? t.unloadTimber : t.loadTimber}
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="border-t border-white/10 pt-1 text-[11px] text-stone-300">
                  {t.onFootHint}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* EXPANDED SATELLITE MAP MODAL (click minimap to toggle) */}
      {fullMapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Велика карта Молодецької Ферми"
            className="flex max-h-[92vh] w-full max-w-2xl flex-col gap-3 rounded-xl border border-amber-300/35 bg-[#171512]/96 p-4 text-stone-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-white">
                  КАРТА РЕГІОНУ «МОЛОДЕЦЬКА ФЕРМА» (Ваші поля: {hud.ownedFieldIds.length} / {MAP_FIELDS.length})
                </h2>
                <p className="text-[11px] text-stone-300">
                  Натисніть на будь-яке поле з позначкою «₴», щоб купити його · Помаранчеві мітки — техніка NPC на полях (можна сісти [E]!)
                </p>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setFullMapOpen(false)}
                className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-stone-200 hover:bg-white/20"
              >
                Закрити
              </button>
            </div>
            <div className="mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-lg border border-white/15">
              <SatelliteMapSvg
                hud={hud}
                missionZoneId={missionZone.id}
                navColor={navTarget.color}
                playerMapPos={playerMapPos}
                detailed
                selectedFieldId={selectedMapFieldId}
                onSelectField={(fid) => setSelectedMapFieldId(fid)}
                cityLabel={t.cityMapLabel}
                remotePlayers={mpSnapshot.players}
                localUid={mpSnapshot.user?.uid ?? null}
              />
            </div>
            {selectedMapField && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-400/40 bg-cyan-950/40 px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-white">{selectedMapField.label}</span>{' '}
                  <span className="text-stone-300">
                    ({selectedMapField.kind === 'grass' ? 'Лука / Сіно' : selectedMapField.cropType === 'sunflower' ? 'Соняшник' : 'Зернові'})
                  </span>
                </div>
                {hud.ownedFieldIds.includes(selectedMapField.id) ? (
                  <span className="rounded bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-300">
                    Ваше поле
                  </span>
                ) : (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => onBuyField(selectedMapField.id)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 font-extrabold transition ${
                      hud.money >= selectedMapField.price
                        ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                        : 'bg-amber-900/70 text-amber-200 hover:bg-amber-800/80'
                    }`}
                  >
                    Купити поле за {selectedMapField.price} ₴
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-stone-200">
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="storage" /> Власний елеватор
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="shop" /> Магазин техніки
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="wash" /> Автомийка
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="fuel" /> АЗС
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="pigs" /> Свиноферма
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="sheep" /> Вівчарник
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="cows" /> Корівник
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="dairy" /> Молокозавод
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="manure_depot" /> Прийом перегною
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="water_tower" /> Водонапірна башта
              </span>
              <span className="inline-flex items-center gap-1.5">
                <LandmarkLegendIcon icon="train" /> 4-колійна Залізниця /
                <LandmarkLegendIcon icon="port" /> Порт /
                <LandmarkLegendIcon icon="windmill" /> Млин
              </span>
            </div>
          </div>
        </div>
      )}
      <ChatWidget />
      <MultiplayerModal
        open={mpOpen}
        onClose={() => setMpOpen(false)}
        currentTimeOfDay={hud.timeOfDay}
        onRemoteTimeOfDayChange={onRemoteTimeOfDayChange}
      />
    </div>
  );
}
