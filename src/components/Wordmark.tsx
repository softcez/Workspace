import React from 'react';

interface WordmarkProps {
  compact?: boolean;
}

export const Wordmark: React.FC<WordmarkProps> = ({ compact = false }) => {
  return (
    <span
      className={`inline-flex items-center font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2] select-none ${
        compact ? 'text-[15px]' : 'text-[18px]'
      }`}
    >
      Workspace
    </span>
  );
};
