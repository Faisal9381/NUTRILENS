import React from 'react';
import Svg, { Path, Circle, Rect, Line, Polyline } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  focused?: boolean;
}

const DEFAULT_COLOR = '#5E359B';
const DEFAULT_SW = 1.85;

/**
 * Official 4-color Google "G" SVG Logo
 */
export function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </Svg>
  );
}

/** Clean house outline (Instagram-inspired) */
export function HomeIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 10.5L12 3.5L20.5 10.5V19.5C20.5 20.33 19.83 21 19 21H14.8C14.36 21 14 20.64 14 20.2V15.5C14 14.4 13.1 13.5 12 13.5C10.9 13.5 10 14.4 10 15.5V20.2C10 20.64 9.64 21 9.2 21H5C4.17 21 3.5 20.33 3.5 19.5V10.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Balanced comparison scales outline */
export function CompareIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="4" x2="12" y2="20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="8" y1="20" x2="16" y2="20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="5" y1="7" x2="19" y2="7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path
        d="M5 7L2.8 13.2C2.8 14.75 3.8 15.8 5.2 15.8C6.6 15.8 7.6 14.75 7.6 13.2L5 7Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M19 7L16.4 13.2C16.4 14.75 17.4 15.8 18.8 15.8C20.2 15.8 21.2 14.75 21.2 13.2L19 7Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Modern scan-frame outline */
export function ScanFrameIcon({ size = 24, color = '#FFFFFF', strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 8V6C4 4.9 4.9 4 6 4H8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M16 4H18C19.1 4 20 4.9 20 6V8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20 16V18C20 19.1 19.1 20 18 20H16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M8 20H6C4.9 20 4 19.1 4 18V16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="7" y1="12" x2="17" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Minimal geometric AI / Robot outline */
export function NutriAIIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="3.5" x2="12" y2="6.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Circle cx="12" cy="2.8" r="1" fill={color} />
      <Rect x="4.5" y="6.5" width="15" height="12" rx="4.5" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="9.2" cy="12" r="1.2" fill={color} />
      <Circle cx="14.8" cy="12" r="1.2" fill={color} />
      <Path d="M9.5 15.2C10.3 15.9 13.7 15.9 14.5 15.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Minimal user silhouette outline */
export function ProfileIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="3.6" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M5 19.8C5.8 16.6 8.6 14.8 12 14.8C15.4 14.8 18.2 16.6 19 19.8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Elegant logout arrow symbol */
export function SignOutIcon({ size = 20, color = '#D94B45', strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14 4H7C5.34 4 4 5.34 4 7V17C4 18.66 5.34 20 7 20H14"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="10" y1="12" x2="20" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline
        points="16.5 8.5 20 12 16.5 15.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Minimal document/scan outline ("My Scans") */
export function ScansDocIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 3.5H14.2L18.5 7.8V19C18.5 19.83 17.83 20.5 17 20.5H7C6.17 20.5 5.5 19.83 5.5 19V5C5.5 4.17 6.17 3.5 7 3.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M14 3.5V8H18.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="8.8" y1="12.5" x2="15.2" y2="12.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="8.8" y1="16" x2="13.2" y2="16" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Refined folder/catalog outline ("Food Catalog") */
export function CatalogFolderIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 7C3.5 5.9 4.4 5 5.5 5H9.6L11.5 7.2H18.5C19.6 7.2 20.5 8.1 20.5 9.2V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V7Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Simple trophy outline ("My Rewards") */
export function RewardsTrophyIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 4.5H17V10C17 12.76 14.76 15 12 15C9.24 15 7 12.76 7 10V4.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M7 6.5H4.5C4.5 9.2 5.4 10.8 7 11" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M17 6.5H19.5C19.5 9.2 18.6 10.8 17 11" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="12" y1="15" x2="12" y2="19.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="8.5" y1="19.5" x2="15.5" y2="19.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Minimalist gallery / photo outline */
export function GalleryIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3.5" y="4.5" width="17" height="15" rx="3.5" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="9" cy="9.8" r="1.5" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M4.5 17L9.5 12.5L13.2 15.8L16 13.2L19.8 17"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Minimalist camera outline */
export function CameraIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8.5C4 7.4 4.9 6.5 6 6.5H8.2L9.6 4.5H14.4L15.8 6.5H18C19.1 6.5 20 7.4 20 8.5V17.5C20 18.6 19.1 19.5 18 19.5H6C4.9 19.5 4 18.6 4 17.5V8.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="13" r="3.2" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

/** Minimalist 4-point sparkle */
export function SparkleIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.5L14 9.5L20 11.5L14 13.5L12 19.5L10 13.5L4 11.5L10 9.5L12 3.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Minimalist search outline */
export function SearchIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="6.5" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="16" y1="16" x2="20.2" y2="20.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Minimalist tag / label outline */
export function TagIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 11.5V6C4.5 5.17 5.17 4.5 6 4.5H11.5L19.5 12.5L12.5 19.5L4.5 11.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="8.5" cy="8.5" r="1.1" fill={color} />
    </Svg>
  );
}

/** Minimalist food / utensils outline */
export function FoodIcon({ size = 22, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7 4V10.5C7 11.88 8.12 13 9.5 13C10.88 13 12 11.88 12 10.5V4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="9.5" y1="4" x2="9.5" y2="20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M16.5 4V20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M16.5 4C18.4 4.8 19 7.2 19 10.5H16.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Minimalist check circle */
export function CheckCircleIcon({ size = 20, color = '#218653', strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth={strokeWidth} />
      <Polyline points="8.5 12.2 11 14.7 15.8 9.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Minimalist alert triangle */
export function AlertIcon({ size = 20, color = '#D94B45', strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4L20.5 19H3.5L12 4Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="12" y1="10" x2="12" y2="14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Circle cx="12" cy="16.5" r="0.9" fill={color} />
    </Svg>
  );
}

/** Minimalist activity / pulse outline */
export function PulseIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="3 12 7 12 10 5.5 14 18.5 17 12 21 12"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Minimalist dumbbell / fitness outline */
export function FitnessIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="6.5" y1="12" x2="17.5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Rect x="4.5" y="8" width="2.5" height="8" rx="1.2" stroke={color} strokeWidth={strokeWidth} />
      <Rect x="17" y="8" width="2.5" height="8" rx="1.2" stroke={color} strokeWidth={strokeWidth} />
      <Line x1="2.8" y1="9.5" x2="2.8" y2="14.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="21.2" y1="9.5" x2="21.2" y2="14.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Minimalist droplet / sugar / hydration outline */
export function DropletIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.8C12 3.8 6.5 10.2 6.5 14.3C6.5 17.45 8.96 20 12 20C15.04 20 17.5 17.45 17.5 14.3C17.5 10.2 12 3.8 12 3.8Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Minimalist leaf / clean nutrition outline */
export function LeafIcon({ size = 20, color = DEFAULT_COLOR, strokeWidth = DEFAULT_SW }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19 5C12.5 5 7 8.5 7 15C7 17.2 8.8 19 11 19C17.5 19 19 13.5 19 5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M6.5 19.5C8.5 16.5 11.5 13.5 15 10.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}
