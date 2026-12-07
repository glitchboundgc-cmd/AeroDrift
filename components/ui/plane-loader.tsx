import type { CSSProperties } from "react";

type PlaneLoaderProps = {
  label?: string;
  size?: number;
  className?: string;
  decorative?: boolean;
};

export function PlaneLoader({ label = "Loading", size = 160, className = "", decorative = false }: PlaneLoaderProps) {
  return (
    <div
      role={decorative ? undefined : "status"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      className={`plane-loader ${className}`.trim()}
      style={{ "--plane-loader-size": `${size}px` } as CSSProperties}
    >
      <div className="plane-loader__frame" aria-hidden="true">
        <svg className="plane-loader__layer plane-loader__letter" viewBox="0 0 550 550">
          <path className="plane-loader__letter-mark" fill="#1b3a3c" fillRule="evenodd" d="M155 393 L237 148 L302 148 L385 393 L332 393 L318 350 L222 350 L207 393 Z M236 297 L268 200 L300 297 Z" />
          <path fill="#ef6f4f" d="M268 222 L289 284 Q289 292 281 292 L256 292 Q248 292 250 284 Z" />
        </svg>
        <svg className="plane-loader__layer plane-loader__air" viewBox="0 0 550 550">
          <g className="plane-loader__air-lines" fill="none" stroke="#14603a" strokeWidth="8" strokeLinecap="round">
            <path d="M62 214 L100 214" />
            <path d="M30 246 L86 246" />
            <path d="M54 336 L100 336" />
            <path d="M18 300 L72 300" />
          </g>
        </svg>
        <svg className="plane-loader__layer plane-loader__plane" viewBox="0 0 550 550">
          <g className="plane-loader__plane-structure" stroke="#1b3a3c" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
            <path fill="#ef6f4f" d="M240 292 L196 372 L222 378 L300 300 Z" />
            <path fill="#ef6f4f" d="M136 262 L104 200 L132 196 L166 262 Z" />
            <path fill="#ef6f4f" d="M262 254 L212 170 L244 164 L336 254 Z" />
            <path className="plane-loader__plane-body" fill="#fdfdfb" d="M120 262 Q120 236 146 236 L392 236 Q446 236 448 276 Q446 316 392 316 L146 316 Q120 316 120 290 Z" />
            <path className="plane-loader__plane-stripe" fill="none" strokeWidth="6" d="M134 282 L420 282" />
          </g>
          <g className="plane-loader__plane-details" fill="#1b3a3c">
            <circle cx="322" cy="262" r="9" />
            <circle cx="356" cy="262" r="9" />
            <circle cx="390" cy="262" r="9" />
          </g>
        </svg>
      </div>
    </div>
  );
}
