"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { toDataURL } from "qrcode";

export function JoinQr({
  url,
  size = 110,
  compact = false,
}: {
  url: string;
  size?: number;
  compact?: boolean;
}) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let active = true;
    void toDataURL(url, {
      width: Math.max(160, size * 2),
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((data) => {
        if (active) setImage(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, size]);
  return image ? (
    <div className="join-qr" style={compact ? { justifyContent: "center" } : undefined}>
      <Image
        src={image}
        width={size}
        height={size}
        alt="QR code to join this lecture"
        unoptimized
      />
      {!compact && (
        <span>
          Scan, join,
          <br />
          follow along.
        </span>
      )}
    </div>
  ) : null;
}
