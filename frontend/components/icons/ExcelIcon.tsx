import React from 'react';

interface ExcelIconProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Microsoft Excel brand-style icon (green document with a white "X").
 * Used on all Import / Export / Template buttons that deal with Excel/CSV files.
 */
export const ExcelIcon: React.FC<ExcelIconProps> = ({ size = 18, className, title }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label={title || 'Excel'}
  >
    {title ? <title>{title}</title> : null}
    {/* Document body */}
    <path
      fill="#107C41"
      d="M29 6H10a2 2 0 0 0-2 2v32a2 2 0 0 0 2 2h28a2 2 0 0 0 2-2V17L29 6z"
    />
    {/* Folded corner */}
    <path fill="#185C37" d="M29 6v11h11L29 6z" />
    {/* Inner green spreadsheet area */}
    <rect x="14" y="22" width="22" height="14" rx="1" fill="#FFFFFF" opacity="0.15" />
    {/* White X */}
    <path
      fill="#FFFFFF"
      d="M22.3 22h3.1l2.1 3.4 2.1-3.4h3.1l-3.6 5.5 3.8 5.9h-3.2l-2.2-3.6-2.2 3.6h-3.2l3.8-5.9-3.6-5.5z"
    />
  </svg>
);

export default ExcelIcon;
