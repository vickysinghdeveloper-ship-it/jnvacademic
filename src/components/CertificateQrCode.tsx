import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface CertificateQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export const CertificateQrCode: React.FC<CertificateQrCodeProps> = ({
  value,
  size = 68,
  className = '',
}) => {
  const { moduleCount, pathData } = useMemo(() => {
    const qr = QRCode.create(value || 'NV-VERIFY', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const parts: string[] = [];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (data[r * count + c]) {
          parts.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }

    return {
      moduleCount: count,
      pathData: parts.join(''),
    };
  }, [value]);

  const quietZone = 2;
  const viewSize = moduleCount + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      className={`bg-[#ffffff] block shrink-0 ${className}`}
      aria-label="Self-Certificate Verification QR Code"
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      <g transform={`translate(${quietZone}, ${quietZone})`}>
        <path d={pathData} fill="#000000" />
      </g>
    </svg>
  );
};
