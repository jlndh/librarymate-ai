"use client";

import React, { useEffect, useState } from "react";
import { Reservation } from "@/lib/types";
import {
  Check,
  Clock,
  Copy,
  MapPin,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";

interface QrTicketModalProps {
  reservation: (Reservation & { qrDataUrl?: string }) | null;
  onClose: () => void;
}

export default function QrTicketModal({
  reservation,
  onClose,
}: QrTicketModalProps) {
  const [qrImg, setQrImg] = useState<string>(reservation?.qrDataUrl || "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!reservation) return;
    if (reservation.qrDataUrl) {
      setQrImg(reservation.qrDataUrl);
      return;
    }
    fetch("/api/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "QR_IMAGE",
        qrToken: reservation.qr_token,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.qrDataUrl) setQrImg(d.qrDataUrl);
      })
      .catch(() => {});
  }, [reservation]);

  if (!reservation) return null;

  const handleCopyToken = () => {
    navigator.clipboard.writeText(reservation.qr_token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-[6px] max-w-md w-full shadow-2xl border border-[#C6C0AA] overflow-hidden">
        {/* Top Ticket Header */}
        <div className="bg-[#333333] p-5 text-white relative border-b-4 border-[#477C78]">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-7 h-7 rounded-[4px] bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 text-[#CCCCCC] text-[11px] font-library-serif uppercase tracking-wider">
            <QrCode className="w-3.5 h-3.5 text-[#58B4EA]" />
            Phiếu Giữ Sách Thư Viện • LibraryMate
          </div>
          <h3 className="text-xl font-bold mt-1 text-white">
            {reservation.reservation_code}
          </h3>
          <p className="text-xs text-[#CCCCCC] mt-0.5">
            Xuất trình mã QR tại Quầy Lưu hành hoặc Kiosk Tự phục vụ
          </p>
        </div>

        {/* Ticket Body */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col items-center justify-center p-4 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5]">
            {qrImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrImg}
                alt="QR Reservation Code"
                className="w-44 h-44 rounded-[4px] bg-white p-2 border border-[#E2DFD5]"
              />
            ) : (
              <div className="w-44 h-44 rounded-[4px] bg-[#EAE7DC] animate-pulse flex items-center justify-center text-xs text-[#666]">
                Đang tạo QR...
              </div>
            )}
            <div className="mt-2.5 flex items-center gap-2">
              <code className="text-xs bg-white px-2.5 py-1 rounded-[3px] border border-[#D4D0C4] text-[#333] font-mono">
                {reservation.qr_token}
              </code>
              <button
                type="button"
                onClick={handleCopyToken}
                className="p-1.5 rounded-[3px] bg-[#EEF5F4] text-[#477C78] hover:bg-[#D8EAF6] cursor-pointer"
                title="Sao chép mã QR để thử quét ở Quầy Thủ thư"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8]">
              <div className="text-[#666]">Tài liệu được giữ</div>
              <div className="font-bold text-[#222] text-sm mt-0.5">
                {reservation.book_title}
              </div>
              <div className="text-[#666] mt-0.5">
                Barcode: <span className="font-mono text-[#333]">{reservation.barcode}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8]">
                <div className="text-[#666] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#477C78]" />
                  Vị trí kệ
                </div>
                <div className="font-semibold text-[#222] mt-1">
                  {reservation.shelf_label}
                </div>
                <div className="text-[11px] text-[#666]">
                  Quầy Lưu hành Thư viện
                </div>
              </div>

              <div className="p-3 rounded-[4px] bg-[#FFF9EB] border border-[#EED799]">
                <div className="text-[#7A5400] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Hạn giữ 24 giờ
                </div>
                <div className="font-semibold text-[#4D3500] mt-1">
                  {new Date(reservation.expires_at).toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  •{" "}
                  {new Date(reservation.expires_at).toLocaleDateString("vi-VN")}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-[4px]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Bản sao vật lý đã được khóa riêng cho thẻ của bạn.</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-sm cursor-pointer"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
}
