// Copied from brain-trails-app/src/components/coins/trialArt.tsx by `npm run twins`: the app is the source.
// Never edited here.
/**
 * The coins of the story's games that are still first try-outs (`src/prototypes`), drawn
 * like the others in `art.tsx`: an object with a face on a disc of its own colour.
 *
 * When the real game is published its drawing moves to `art.tsx` with its slug.
 */
import type { ReactNode } from "react";

import type { TrialSlug } from "./games";

/** Somebody with a face: the object of each coin. */
export const TRIAL_OBJECT: Record<TrialSlug, ReactNode> = {
  orologio: (
    <>
      <path d="M108 30 H132 V48 H108 Z" fill="#2B4767" />
      <path d="M84 30 H156" stroke="#2B4767" strokeWidth="11" strokeLinecap="round" />
      <path
        d="M92 184 L80 206 M80 206 H66 M148 184 L160 206 M160 206 H174"
        fill="none"
        stroke="#17302C"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="120" cy="116" r="78" fill="#2B4767" />
      <path d="M175 61 A78 78 0 0 1 120 194 A96 96 0 0 0 175 61 Z" fill="#1C3350" />
      <circle cx="120" cy="116" r="65" fill="#FFF8EA" />
      <path
        d="M120.0 58.0 L120.0 70.0"
        stroke="#48698F"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M149.0 65.8 L146.0 71.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M170.2 87.0 L165.0 90.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M178.0 116.0 L166.0 116.0"
        stroke="#48698F"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M170.2 145.0 L165.0 142.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M149.0 166.2 L146.0 161.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M120.0 174.0 L120.0 162.0"
        stroke="#48698F"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M91.0 166.2 L94.0 161.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M69.8 145.0 L75.0 142.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M62.0 116.0 L74.0 116.0"
        stroke="#48698F"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M69.8 87.0 L75.0 90.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M91.0 65.8 L94.0 71.0"
        stroke="#48698F"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M120 112 L92 88" stroke="#17302C" strokeWidth="9" strokeLinecap="round" />
      <path d="M120 112 L148 76" stroke="#F27A6E" strokeWidth="7" strokeLinecap="round" />
      <circle cx="120" cy="112" r="8" fill="#17302C" />
      <ellipse cx="90" cy="144" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <ellipse cx="150" cy="144" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <circle cx="99" cy="133" r="5.2" fill="#17302C" />
      <circle cx="141" cy="133" r="5.2" fill="#17302C" />
      <circle cx="100.7" cy="131.2" r="1.8" fill="#fff" />
      <circle cx="142.7" cy="131.2" r="1.8" fill="#fff" />
      <path
        d="M112.0 144 Q120 153 128.0 144"
        fill="none"
        stroke="#17302C"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  "parola-giusta": (
    <>
      <path
        d="M78 170 L58 208 M162 170 L182 208"
        stroke="#9C7248"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <rect x="36" y="52" width="168" height="122" rx="14" fill="#9C7248" />
      <path
        d="M186 52 H190 A14 14 0 0 1 204 66 V160 A14 14 0 0 1 190 174 H50 C120 172 176 140 186 52 Z"
        fill="#7E5834"
      />
      <rect x="48" y="64" width="144" height="98" rx="7" fill="#2F6B5E" />
      <path
        d="M66 106 L78 76 L90 106 M71 96 H85"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M108 76 V106 M108 77 H118 A7 7 0 0 1 118 91 H108 M118 91 A7.5 7.5 0 0 1 118 106 H108"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M172 82 A15 15 0 1 0 172 101"
        fill="none"
        stroke="#F9CB46"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <rect x="104" y="166" width="40" height="11" rx="5" fill="#FFF8EA" />
      <rect x="150" y="167" width="22" height="9" rx="4" fill="#F9CB46" />
      <ellipse cx="92" cy="138" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <ellipse cx="148" cy="138" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <circle cx="101" cy="127" r="5.2" fill="#FFF8EA" />
      <circle cx="139" cy="127" r="5.2" fill="#FFF8EA" />
      <circle cx="102.7" cy="125.2" r="1.8" fill="#2F6B5E" />
      <circle cx="140.7" cy="125.2" r="1.8" fill="#2F6B5E" />
      <path
        d="M112.0 137 Q120 146 128.0 137"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  ricordati: (
    <>
      <path
        d="M38 140 C34 96 66 70 120 70 C174 70 206 96 202 140 C200 174 178 186 120 186 C62 186 40 174 38 140 Z"
        fill="#D98B45"
      />
      <path
        d="M202 140 C200 174 178 186 120 186 C62 186 40 174 38 140 C56 166 88 168 120 168 C152 168 186 166 202 140 Z"
        fill="#B56A2B"
      />
      <path
        d="M62 104 C70 92 80 86 92 84"
        fill="none"
        stroke="#F3BE80"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M158 88 C166 94 170 102 171 112 M180 102 C187 109 190 118 190 127"
        fill="none"
        stroke="#F3BE80"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path d="M120 72 C92 28 56 44 68 66 C76 82 100 80 120 72 Z" fill="#435191" />
      <path d="M120 72 C148 28 184 44 172 66 C164 82 140 80 120 72 Z" fill="#5B6DB8" />
      <path
        d="M116 74 C104 90 98 98 86 104 M124 74 C136 90 142 94 152 98"
        fill="none"
        stroke="#435191"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="120" cy="71" r="12" fill="#343F78" />
      <path
        d="M88 184 L78 206 M78 206 H64 M152 184 L162 206 M162 206 H176"
        fill="none"
        stroke="#17302C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="90" cy="137" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <ellipse cx="150" cy="137" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <circle cx="99" cy="126" r="5.2" fill="#17302C" />
      <circle cx="141" cy="126" r="5.2" fill="#17302C" />
      <circle cx="100.7" cy="124.2" r="1.8" fill="#fff" />
      <circle cx="142.7" cy="124.2" r="1.8" fill="#fff" />
      <path
        d="M112.0 138 Q120 147 128.0 138"
        fill="none"
        stroke="#17302C"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  binario: (
    <>
      <path
        d="M150 44 C150 28 170 32 168 20 M164 50 C178 42 186 46 190 32"
        fill="none"
        stroke="#fff"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path d="M136 48 H164 L160 100 H140 Z" fill="#2B4767" />
      <rect x="130" y="40" width="40" height="13" rx="6" fill="#F9CB46" />
      <path d="M56 74 H112 V100 H56 Z" fill="#435191" />
      <rect x="50" y="62" width="68" height="15" rx="7" fill="#343F78" />
      <rect x="70" y="81" width="28" height="19" rx="4" fill="#FEEBAE" />
      <rect x="42" y="92" width="156" height="92" rx="30" fill="#435191" />
      <path
        d="M168 92 A30 30 0 0 1 198 122 V154 A30 30 0 0 1 168 184 H72 C140 180 172 150 168 92 Z"
        fill="#343F78"
      />
      <circle cx="120" cy="136" r="41" fill="#F5F1E5" />
      <circle cx="120" cy="136" r="41" fill="none" stroke="#F9CB46" strokeWidth="7" />
      <circle cx="60" cy="122" r="10" fill="#F9CB46" />
      <circle cx="180" cy="122" r="10" fill="#F9CB46" />
      <path d="M50 184 H190 L176 206 H64 Z" fill="#D9574F" />
      <path
        d="M92 184 L86 206 M120 184 V206 M148 184 L154 206"
        stroke="#9E3336"
        strokeWidth="5"
      />
      <ellipse cx="96" cy="143" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <ellipse cx="144" cy="143" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <circle cx="105" cy="132" r="5.2" fill="#17302C" />
      <circle cx="135" cy="132" r="5.2" fill="#17302C" />
      <circle cx="106.7" cy="130.2" r="1.8" fill="#fff" />
      <circle cx="136.7" cy="130.2" r="1.8" fill="#fff" />
      <path
        d="M113.0 144 Q120 153 127.0 144"
        fill="none"
        stroke="#17302C"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  "festa-in-piazza": (
    <>
      <path d="M62 100 L26 56" stroke="#E2CBA6" strokeWidth="10" strokeLinecap="round" />
      <circle cx="25" cy="54" r="12" fill="#FFF8EA" />
      <path
        d="M178 100 L214 56"
        stroke="#E2CBA6"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <circle cx="215" cy="54" r="12" fill="#FFF8EA" />
      <path
        d="M46 104 H194 V176 C194 196 160 208 120 208 C80 208 46 196 46 176 Z"
        fill="#D9574F"
      />
      <path
        d="M194 104 V176 C194 196 160 208 128 208 C156 200 166 150 164 104 Z"
        fill="#B23F3C"
      />
      <path
        d="M46 178 C46 198 80 210 120 210 C160 210 194 198 194 178"
        fill="none"
        stroke="#F9CB46"
        strokeWidth="11"
      />
      <path
        d="M54 118 L70 184 L84 128 M186 118 L170 184 L156 128"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <ellipse cx="120" cy="104" rx="76" ry="25" fill="#F9CB46" />
      <ellipse cx="120" cy="101" rx="64" ry="18" fill="#FFF8EA" />
      <g>
        <ellipse cx="92" cy="163" rx="7" ry="5" fill="#FBB9AC" opacity="0.7" />
        <ellipse cx="148" cy="163" rx="7" ry="5" fill="#FBB9AC" opacity="0.7" />
        <circle cx="101" cy="152" r="5.2" fill="#17302C" />
        <circle cx="139" cy="152" r="5.2" fill="#17302C" />
        <circle cx="102.7" cy="150.2" r="1.8" fill="#fff" />
        <circle cx="140.7" cy="150.2" r="1.8" fill="#fff" />
        <path
          d="M111.0 165 Q120 174 129.0 165"
          fill="none"
          stroke="#17302C"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </>
  ),
  "altra-porta": (
    <>
      <path d="M56 204 V98 A64 64 0 0 1 184 98 V204 Z" fill="#9C7248" />
      <path
        d="M184 98 V204 H168 V98 A52 52 0 0 0 130 35 A64 64 0 0 1 184 98 Z"
        fill="#7E5834"
      />
      <path d="M70 204 V98 A50 50 0 0 1 170 98 V204 Z" fill="#17302C" />
      <path d="M70 98 A50 50 0 0 1 170 98 V204 H70 Z" fill="#435191" />
      <path d="M154 62 A50 50 0 0 1 170 98 V204 H152 Z" fill="#343F78" />
      <path
        d="M84 96 A36 36 0 0 1 116 62 V98 H84 Z M124 62 A36 36 0 0 1 156 96 V98 H124 Z"
        fill="#FEEBAE"
      />
      <rect x="86" y="160" width="68" height="32" rx="6" fill="#5B6DB8" />
      <circle cx="157" cy="146" r="7" fill="#F9CB46" />
      <rect x="46" y="202" width="148" height="13" rx="6" fill="#7E5834" />
      <ellipse cx="93" cy="133" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <ellipse cx="147" cy="133" rx="7" ry="5" fill="#F27A6E" opacity="0.7" />
      <circle cx="102" cy="122" r="5.2" fill="#FFF8EA" />
      <circle cx="138" cy="122" r="5.2" fill="#FFF8EA" />
      <circle cx="103.7" cy="120.2" r="1.8" fill="#435191" />
      <circle cx="139.7" cy="120.2" r="1.8" fill="#435191" />
      <path
        d="M112.0 134 Q120 143 128.0 134"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
};

/** What is behind it, clipped to the disc. */
export const TRIAL_WORLD: Record<TrialSlug, ReactNode> = {
  orologio: (
    <>
      <circle cx="62" cy="66" r="30" fill="#CFE0F8" />
      <path d="M0 186 H240 V250 H0 Z" fill="#5F86CB" />
      <path d="M0 204 H240" stroke="#CFE0F8" strokeWidth="6" strokeDasharray="18 14" />
    </>
  ),
  "parola-giusta": (
    <>
      <circle cx="172" cy="70" r="34" fill="#F6D6BF" />
      <path d="M0 190 H240 V250 H0 Z" fill="#C27B4E" />
      <path
        d="M30 208 H92 M140 216 H206"
        stroke="#DE9A6E"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  ricordati: (
    <>
      <circle cx="120" cy="116" r="74" fill="#FDE0D9" />
      <path d="M0 190 H240 V250 H0 Z" fill="#E58F86" />
    </>
  ),
  binario: (
    <>
      <circle cx="66" cy="64" r="28" fill="#D5F0E5" />
      <path d="M0 150 C60 116 170 116 240 150 V250 H0 Z" fill="#69B699" />
      <path d="M70 250 L104 150 H136 L170 250 Z" fill="#22604D" />
      <path d="M84 214 H156 M92 186 H148" stroke="#97D6BE" strokeWidth="6" />
    </>
  ),
  "festa-in-piazza": (
    <>
      <path d="M0 190 H240 V250 H0 Z" fill="#965B90" />
      <path
        d="M10 44 C70 74 170 74 230 44"
        fill="none"
        stroke="#532552"
        strokeWidth="4"
      />
      <path d="M36 56 L58 64 L42 82 Z" fill="#F9CB46" />
      <path d="M78 68 L102 71 L88 90 Z" fill="#FFF8EA" />
      <path d="M138 71 L162 68 L152 90 Z" fill="#F9CB46" />
      <path d="M182 64 L204 56 L198 82 Z" fill="#FFF8EA" />
    </>
  ),
  "altra-porta": (
    <>
      <circle cx="54" cy="72" r="26" fill="#F8ECD2" />
      <path d="M0 192 H240 V250 H0 Z" fill="#CFAE72" />
      <path d="M88 250 L98 200 H150 L166 250 Z" fill="#F8ECD2" />
    </>
  ),
};
