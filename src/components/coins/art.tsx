/**
 * The six games' objects and their worlds, in full colour on a disc in the ability's
 * colour: flat tones only, no outline on the disc, no gradient. Drawn in a 240-unit box.
 *
 * Written once from the design canvas, then edited here.
 */
import type { ReactNode } from "react";
import type { GameSlug } from "./games";
import styles from "./coins.module.css";

/** Somebody with a face, moving: the object of each coin. */
export const OBJECT: Record<GameSlug, ReactNode> = {
  attraversamento: (
    <>
      <path d="M66 128 L24 108 L30 128 L20 142 L70 150 Z" fill="#2B4767" />
      <path
        d="M104 168 L94 204 M94 204 L82 210 M94 204 L108 210"
        fill="none"
        stroke="#F2A93B"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M132 166 L156 184 L152 200 M152 200 L166 200"
        fill="none"
        stroke="#F2A93B"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M58 134 C62 104 100 92 128 96 C138 84 140 70 150 62 C170 50 196 64 194 88 C192 116 180 150 148 166 C112 182 60 172 58 134 Z"
        fill="#48698F"
      />
      <path
        d="M136 104 C150 112 174 112 190 100 C186 124 176 142 160 156 C142 146 134 124 136 104 Z"
        fill="#6FB9AE"
      />
      <path
        d="M84 160 C104 176 140 172 158 158 C140 160 108 160 84 160 Z"
        fill="#34506F"
      />
      <g className={styles.wing}>
        <path
          d="M72 124 C56 96 44 74 52 44 C68 56 74 52 82 38 C94 52 98 50 108 42 C116 74 124 108 116 136 C102 146 82 142 72 124 Z"
          fill="#A9C1DA"
        />
        <path
          d="M64 78 C76 86 90 88 108 80 M70 104 C84 112 98 112 114 104"
          fill="none"
          stroke="#7E9BBA"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
      <path d="M190 78 L216 88 L191 97 Z" fill="#F9CB46" />
      <path d="M191 88 L208 88" stroke="#B07610" strokeWidth="2.5" />
      <circle cx="171" cy="80" r="11" fill="#fff" />
      <g className={styles.eye}>
        <circle cx="174" cy="81" r="6" fill="#17302C" />
        <circle cx="176" cy="79" r="2" fill="#fff" />
      </g>
      <ellipse cx="160" cy="99" rx="8" ry="5.5" fill="#F9A79B" />
    </>
  ),
  "rotonda-amici": (
    <>
      <g transform="rotate(-7 120 150)">
        <g fill="#EAF6F3" stroke="#17302C" strokeWidth="8">
          <circle cx="70" cy="172" r="30" />
          <circle cx="176" cy="172" r="30" />
        </g>
        <g stroke="#9DB5B0" strokeWidth="2.6">
          <path d="M70 146 V198 M44 172 H96 M52 154 L88 190 M88 154 L52 190" />
          <path d="M176 146 V198 M150 172 H202 M158 154 L194 190 M194 154 L158 190" />
        </g>
        <path
          d="M70 172 L98 128 L152 128 L118 172 Z M98 128 L118 172 M152 128 L176 172 M152 128 L148 110 L166 106"
          fill="none"
          stroke="#F9CB46"
          strokeWidth="8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M86 124 H110"
          stroke="#17302C"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M98 120 L132 140 L118 174"
          fill="none"
          stroke="#37296B"
          strokeWidth="16"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <ellipse
          cx="125"
          cy="180"
          rx="11"
          ry="6.5"
          fill="#fff"
          transform="rotate(8 125 180)"
        />
        <path
          d="M88 118 C86 90 104 72 134 74 C142 76 144 88 136 96 C122 104 114 112 110 124 Z"
          fill="#F27A6E"
        />
        <path
          d="M88 118 C87 104 91 94 98 86 C100 100 104 112 110 124 Z"
          fill="#D9574F"
        />
        <path
          d="M126 86 L146 104 L164 106"
          fill="none"
          stroke="#F27A6E"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="165" cy="106" r="7" fill="#F7D0B4" />
        <circle cx="154" cy="58" r="25" fill="#F7D0B4" />
        <path
          d="M128 56 C126 30 150 22 166 30 C178 36 182 46 180 54 C164 50 146 52 128 56 Z"
          fill="#F9CB46"
        />
        <path
          d="M140 32 C146 38 150 44 151 51 M158 28 C162 34 165 42 166 50"
          fill="none"
          stroke="#B07610"
          strokeWidth="3.5"
        />
        <g className={styles.eye}>
          <circle cx="158" cy="62" r="4.6" fill="#17302C" />
          <circle cx="173" cy="62" r="4.6" fill="#17302C" />
        </g>
        <path
          d="M160 71 Q167 79 174 70"
          fill="none"
          stroke="#17302C"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <ellipse cx="149" cy="71" rx="6" ry="4.5" fill="#F27A6E" opacity=".7" />
      </g>
    </>
  ),
  "banco-del-mercato": (
    <>
      <path
        d="M96 164 L82 184 L92 200"
        fill="none"
        stroke="#17302C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M146 164 L166 176 L180 168"
        fill="none"
        stroke="#17302C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        cx="97"
        cy="202"
        rx="11"
        ry="6.5"
        fill="#fff"
        transform="rotate(10 97 202)"
      />
      <ellipse
        cx="186"
        cy="164"
        rx="11"
        ry="6.5"
        fill="#fff"
        transform="rotate(-48 186 164)"
      />
      <path
        d="M68 118 L44 96 L38 76"
        fill="none"
        stroke="#17302C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M174 116 L198 98 L206 78"
        fill="none"
        stroke="#17302C"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="37" cy="72" r="8" fill="#fff" />
      <circle cx="207" cy="74" r="8" fill="#fff" />
      <path
        d="M62 120 C62 84 90 68 121 68 C154 68 180 86 180 120 C180 154 154 174 121 174 C88 174 62 154 62 120 Z"
        fill="#F5832B"
      />
      <path
        d="M62 120 C62 154 88 174 121 174 C154 174 180 154 180 120 C172 146 150 158 122 158 C94 158 72 146 62 120 Z"
        fill="#D9641A"
      />
      <path
        d="M78 100 C84 88 94 81 106 78"
        fill="none"
        stroke="#FFC48A"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M120 72 C118 60 120 52 126 44"
        fill="none"
        stroke="#5A3A22"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <g className={styles.leaf}>
        <path
          d="M124 58 C136 34 160 32 178 42 C168 62 144 68 124 58 Z"
          fill="#12695F"
        />
        <path
          d="M128 57 C142 50 156 46 170 44"
          fill="none"
          stroke="#58A99C"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <ellipse cx="93" cy="126" rx="7" ry="5" fill="#B8430F" opacity="0.55" />
      <ellipse cx="149" cy="126" rx="7" ry="5" fill="#B8430F" opacity="0.55" />
      <g className={styles.eye}>
        <circle cx="102" cy="116" r="5.2" fill="#17302C" />
        <circle cx="140" cy="116" r="5.2" fill="#17302C" />
        <circle cx="103.7" cy="114.2" r="1.8" fill="#fff" />
        <circle cx="141.7" cy="114.2" r="1.8" fill="#fff" />
      </g>
      <path
        d="M113 124 Q121 138 129 124 Z"
        fill="#8E2F33"
        stroke="#17302C"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
    </>
  ),
  cucina: (
    <>
      <g transform="rotate(8 120 140)">
        <path
          d="M166 92 C206 84 212 150 168 156"
          fill="none"
          stroke="#17302C"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path d="M82 88 L52 96 L84 116 Z" fill="#B7C6D3" />
        <path d="M84 78 H158 L166 130 H76 Z" fill="#EDF2F6" />
        <path d="M134 78 H158 L166 130 H142 Z" fill="#B7C6D3" />
        <rect x="68" y="126" width="106" height="16" rx="8" fill="#8EA2B4" />
        <path
          d="M76 142 H166 L180 198 C160 206 82 206 62 198 Z"
          fill="#EDF2F6"
        />
        <path
          d="M144 142 H166 L180 198 C172 202 162 203 154 204 Z"
          fill="#B7C6D3"
        />
        <path
          d="M92 88 L88 118"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <g className={styles.lid} transform="rotate(-20 158 76)">
          <path d="M80 78 L120 52 L160 78 Z" fill="#8EA2B4" />
          <path d="M120 52 L160 78 H136 Z" fill="#6E8498" />
          <circle cx="120" cy="45" r="9" fill="#F9CB46" />
        </g>
        <ellipse cx="87" cy="174" rx="7" ry="5" fill="#F27A6E" opacity="0.8" />
        <ellipse cx="141" cy="174" rx="7" ry="5" fill="#F27A6E" opacity="0.8" />
        <g className={styles.eye}>
          <circle cx="96" cy="164" r="5.2" fill="#17302C" />
          <circle cx="132" cy="164" r="5.2" fill="#17302C" />
          <circle cx="97.7" cy="162.2" r="1.8" fill="#fff" />
          <circle cx="133.7" cy="162.2" r="1.8" fill="#fff" />
        </g>
        <path
          d="M106 173 Q114 182 122 173"
          fill="none"
          stroke="#17302C"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
      <g className={styles.steam}>
        <path
          d="M66 88 C56 78 74 70 64 58"
          fill="none"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.95"
        />
        <path
          d="M90 70 C80 60 98 52 88 40"
          fill="none"
          stroke="#fff"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.95"
        />
      </g>
      <path
        d="M62 176 L40 164 L36 144"
        fill="none"
        stroke="#EDF2F6"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35" cy="138" r="8" fill="#fff" />
    </>
  ),
  pranzo: (
    <>
      <ellipse cx="120" cy="190" rx="78" ry="13" fill="#B23F3C" />
      <ellipse cx="120" cy="184" rx="78" ry="13" fill="#F27A6E" />
      <ellipse cx="120" cy="182" rx="56" ry="8" fill="#FBB9AC" />
      <path
        d="M88 182 C88 164 104 158 118 164 C128 154 152 160 152 182 Z"
        fill="#A9D16B"
      />
      <circle cx="110" cy="174" r="8" fill="#B23F3C" />
      <circle cx="134" cy="172" r="6" fill="#557F27" />
      <g className={styles.lift}>
        <g transform="rotate(-15 120 120)">
          <path
            d="M50 134 C50 88 82 62 122 62 C162 62 194 88 194 134 Z"
            fill="#4F86A6"
          />
          <path
            d="M150 68 C176 78 194 100 194 134 H160 C164 110 160 86 150 68 Z"
            fill="#356A89"
          />
          <path
            d="M68 116 C72 98 82 86 96 80"
            fill="none"
            stroke="#C4DFEC"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <rect
            x="40"
            y="130"
            width="164"
            height="17"
            rx="8.5"
            fill="#EAF3F7"
          />
          <path
            d="M160 130 H195.500 A8.500 8.500 0 0 1 195.500 147 H160 Z"
            fill="#B9D0DC"
          />
          <circle cx="122" cy="50" r="13" fill="#F27A6E" />
          <circle cx="118" cy="46" r="4" fill="#FBD3CB" />
          <ellipse
            cx="92"
            cy="112"
            rx="7"
            ry="5"
            fill="#F9A79B"
            opacity="0.95"
          />
          <ellipse
            cx="148"
            cy="112"
            rx="7"
            ry="5"
            fill="#F9A79B"
            opacity="0.95"
          />
          <g className={styles.eye}>
            <circle cx="101" cy="102" r="5.2" fill="#17302C" />
            <circle cx="139" cy="102" r="5.2" fill="#17302C" />
            <circle cx="102.7" cy="100.2" r="1.8" fill="#fff" />
            <circle cx="140.7" cy="100.2" r="1.8" fill="#fff" />
          </g>
          <path
            d="M112 111 Q120 120 128 111"
            fill="none"
            stroke="#17302C"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      </g>
    </>
  ),
  montaggio: (
    <>
      <path
        d="M94 168 L76 188 L60 184"
        fill="none"
        stroke="#FDE79B"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M150 168 L164 192 L156 206"
        fill="none"
        stroke="#FDE79B"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        cx="54"
        cy="181"
        rx="11"
        ry="6.5"
        fill="#fff"
        transform="rotate(40 54 181)"
      />
      <ellipse
        cx="162"
        cy="209"
        rx="11"
        ry="6.5"
        fill="#fff"
        transform="rotate(0 162 209)"
      />
      <path
        d="M58 124 L34 138 L30 158"
        fill="none"
        stroke="#FDE79B"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M184 116 L208 104 L204 80"
        fill="none"
        stroke="#FDE79B"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="29" cy="162" r="8" fill="#fff" />
      <circle cx="204" cy="75" r="8" fill="#fff" />
      <g transform="rotate(-6 120 124)">
        <path
          d="M94 82 V66 C94 56 100 50 110 50 H134 C144 50 150 56 150 66 V82"
          fill="none"
          stroke="#FDE79B"
          strokeWidth="12"
        />
        <rect x="54" y="78" width="134" height="94" rx="18" fill="#F27A6E" />
        <path
          d="M54 154 C54 164 62 172 72 172 H170 C180 172 188 164 188 154 V146 H54 Z"
          fill="#D9574F"
        />
        <path
          d="M54 104 V96 C54 86 62 78 72 78 H170 C180 78 188 86 188 96 V104 Z"
          fill="#B23F3C"
        />
        <rect x="107" y="93" width="28" height="24" rx="6" fill="#F9CB46" />
        <rect x="117" y="101" width="8" height="9" rx="3" fill="#B07610" />
        <path
          d="M68 112 V136"
          stroke="#FBB9AC"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <ellipse cx="88" cy="142" rx="7" ry="5" fill="#FFD9A0" opacity="0.9" />
        <ellipse cx="154" cy="142" rx="7" ry="5" fill="#FFD9A0" opacity="0.9" />
        <g className={styles.eye}>
          <circle cx="97" cy="132" r="5.2" fill="#17302C" />
          <circle cx="145" cy="132" r="5.2" fill="#17302C" />
          <circle cx="98.7" cy="130.2" r="1.8" fill="#fff" />
          <circle cx="146.7" cy="130.2" r="1.8" fill="#fff" />
        </g>
        <path
          d="M113 141 Q121 150 129 141"
          fill="none"
          stroke="#17302C"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </>
  ),
};

/** What is behind it, clipped to the disc on a coin and opened up on a game's page. */
export const WORLD: Record<GameSlug, ReactNode> = {
  attraversamento: (
    <>
      <circle cx="150" cy="70" r="46" fill="#F9A093" />
      <path d="M0 178 C70 150 170 150 240 178 V250 H0 Z" fill="#D9574F" />
      <g fill="#FFF8EA">
        <path d="M56 169 L76 165 L58 240 L26 240 Z" />
        <path d="M96 161 L117 159 L110 240 L78 240 Z" />
        <path d="M138 159 L159 161 L172 240 L138 240 Z" />
        <path d="M180 166 L199 170 L228 240 L194 240 Z" />
      </g>
    </>
  ),
  "rotonda-amici": (
    <>
      <circle cx="56" cy="78" r="24" fill="#BFE6DF" />
      <path d="M0 150 C60 96 180 104 240 150 V250 H0 Z" fill="#3A978C" />
      <path d="M0 206 C70 176 170 160 240 160 V250 H0 Z" fill="#155A52" />
      <path
        d="M8 222 C80 196 170 184 236 184"
        fill="none"
        stroke="#BFE6DF"
        strokeWidth="5"
        strokeDasharray="16 13"
      />
    </>
  ),
  "banco-del-mercato": (
    <>
      <path d="M0 168 C70 140 170 140 240 168 V250 H0 Z" fill="#7FAE3F" />
    </>
  ),
  cucina: (
    <>
      <circle cx="120" cy="118" r="76" fill="#8B7ACB" />
      <path d="M0 186 H240 V250 H0 Z" fill="#30235F" />
      <path
        d="M36 206 H84 M150 212 H196"
        stroke="#53418F"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  pranzo: (
    <>
      <g fill="#E3A51F">
        <path d="M120 170 L-70 170 L-67 138 Z" />
        <path d="M120 170 L-59 105 L-45 76 Z" />
        <path d="M120 170 L-26 48 L-3 25 Z" />
        <path d="M120 170 L25 5 L54 -8 Z" />
        <path d="M120 170 L87 -17 L119 -20 Z" />
        <path d="M120 170 L153 -17 L184 -9 Z" />
        <path d="M120 170 L215 5 L241 24 Z" />
        <path d="M120 170 L265 48 L284 74 Z" />
        <path d="M120 170 L299 105 L307 136 Z" />
      </g>
      <path d="M0 192 H240 V250 H0 Z" fill="#E3A51F" />
    </>
  ),
  montaggio: (
    <>
      <circle cx="84" cy="80" r="44" fill="#2A8175" />
      <circle cx="176" cy="66" r="0" fill="#8FCABF" />
      <g transform="translate(240 0) scale(-1 1)">
        <path d="M70 250 C96 130 190 120 260 176 V250 Z" fill="#0A5048" />
        <path d="M-10 250 V196 C40 164 130 170 190 250 Z" fill="#053A34" />
      </g>
      <path
        d="M62 210 C90 176 130 214 160 190 S196 150 204 132"
        fill="none"
        stroke="#FFF8EA"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="0 15"
      />
    </>
  ),
};

/** The market's awning: over the disc's rim on a coin, along the top edge of a page. */
export const AWNING: { coin: ReactNode; page: ReactNode } = {
  coin: Array.from({ length: 6 }, (_, i) => (
    <path
      key={i}
      d={`M${12 + 36 * i} 20 H${48 + 36 * i} V66 A18 17 0 0 1 ${12 + 36 * i} 66 Z`}
      fill={i % 2 ? "#7FAE3F" : "#FFF8EA"}
    />
  )),
  page: Array.from({ length: 6 }, (_, i) => (
    <path
      key={i}
      d={`M${40 * i} -10 H${40 * i + 40} V44 A20 17 0 0 1 ${40 * i} 44 Z`}
      fill={i % 2 ? "#FFF8EA" : "#7FAE3F"}
    />
  )),
};
