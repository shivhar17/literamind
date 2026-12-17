import { Sparkles } from 'lucide-react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export function Logo({ size = 'md', showText = true }: LogoProps) {
  const iconBox =
    size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} flex items-center justify-center bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20`}
      >
        <Sparkles className={iconSize} strokeWidth={2.2} />
      </div>
      {showText && (
        <span className={`${textSize} font-semibold tracking-tight text-slate-900`}>
          LiteraMind <span className="text-indigo-600">AI</span>
        </span>
      )}
    </div>
  );
}
