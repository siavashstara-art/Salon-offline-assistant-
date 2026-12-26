import React from "react";

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  onReset: () => void;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  onChange,
  onReset,
}) => {
  const isBipolar = min < 0;
  const range = max - min;
  const percent = ((value - min) / range) * 100;
  const zeroPercent = isBipolar ? ((0 - min) / range) * 100 : 0;

  const fillStart = isBipolar ? Math.min(percent, zeroPercent) : 0;
  const fillEnd = isBipolar ? Math.max(percent, zeroPercent) : percent;

  const trackBackground = `linear-gradient(to right, #382B20 0%, #382B20 ${fillStart}%, #D4AF37 ${fillStart}%, #D4AF37 ${fillEnd}%, #382B20 ${fillEnd}%, #382B20 100%)`;

  const displayValue = value > 0 && isBipolar ? `+${value}` : String(value);

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <label className="text-[13px] font-medium text-[#F5EFE6] select-none">
          {label}
        </label>
        <button
          type="button"
          onClick={onReset}
          disabled={value === 0}
          title={value !== 0 ? "0" : undefined}
          dir="ltr"
          className={`font-mono text-[12px] tabular-nums transition-colors ${
            value !== 0
              ? "text-[#E5C55C] font-medium hover:underline cursor-pointer"
              : "text-[#9C8E79] cursor-default"
          }`}
        >
          {displayValue}
        </button>
      </div>

      <div className="relative flex items-center" dir="ltr">
        <div
          className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full"
          style={{ background: trackBackground }}
        />
        {isBipolar && (
          <div
            className="pointer-events-none absolute h-2 w-[1px] bg-[#8C7355]"
            style={{ left: `${zeroPercent}%`, transform: "translateX(-50%)" }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={onReset}
          aria-label={label}
          className="studio-slider relative z-10"
        />
      </div>
    </div>
  );
};
