import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Download, ExternalLink, QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/language-provider";
import {
  getCustomerLink,
  getGuestSourceCounts,
  setCustomerLink,
} from "@/lib/customer-chat.functions";
import { fill } from "@/lib/i18n";
import { customerOrigin } from "@/lib/public-site";

export function CustomerShare({ assistantId, status }: { assistantId: string; status: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [origin, setOrigin] = useState("");
  const qr = useRef<HTMLDivElement>(null);
  const client = useQueryClient();
  const save = useServerFn(setCustomerLink);
  const queryKey = ["customer-link", assistantId];
  const {
    data: link,
    isLoading,
    isError,
  } = useQuery({
    queryKey,
    queryFn: () => getCustomerLink({ data: { assistantId } }),
    enabled: open,
  });
  useEffect(() => {
    // A printed code must lead customers to the published site, never to a preview.
    setOrigin(customerOrigin(window.location));
  }, []);
  const { data: guestSources } = useQuery({
    queryKey: ["guest-source-counts", assistantId],
    queryFn: () => getGuestSourceCounts({ data: { assistantId } }),
    enabled: open,
  });
  const url = link && origin ? `${origin}/chat/${link.token}` : "";
  const available = Boolean(link?.enabled && status === "active");

  async function toggle() {
    setPending(true);
    try {
      const result = await save({ data: { assistantId, enabled: !link?.enabled } });
      client.setQueryData(queryKey, result);
    } catch {
      toast.error(t("error.generic"));
    } finally {
      setPending(false);
    }
  }

  function qrSvgSource() {
    const svg = qr.current?.querySelector("svg");
    if (!svg) return null;
    const computed = getComputedStyle(svg);
    return new XMLSerializer()
      .serializeToString(svg)
      .replaceAll("var(--qr-paper)", computed.getPropertyValue("--qr-paper").trim())
      .replaceAll("var(--qr-ink)", computed.getPropertyValue("--qr-ink").trim());
  }

  function saveFile(blob: Blob, name: string) {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function downloadSvg() {
    const source = qrSvgSource();
    if (source) saveFile(new Blob([source], { type: "image/svg+xml" }), "assistant-qr.svg");
  }

  /** Draws the same code at print size, since most print shops and editors expect a picture file. */
  function downloadPng() {
    const source = qrSvgSource();
    if (!source) return;
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const context = canvas.getContext("2d");
      if (!context) {
        toast.error(t("error.generic"));
        return;
      }
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) saveFile(blob, "assistant-qr.png");
        else toast.error(t("error.generic"));
      }, "image/png");
    };
    image.onerror = () => toast.error(t("error.generic"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <QrCode />
          {t("share.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg [&>button:last-child]:hidden">
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2"
            aria-label={t("common.close")}
            title={t("common.close")}
          >
            <X />
          </Button>
        </DialogClose>
        <DialogHeader>
          <DialogTitle>{t("share.title")}</DialogTitle>
          <DialogDescription>{t("share.description")}</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p role="status">{t("common.loading")}</p>
        ) : isError ? (
          <>
            <p role="alert">{t("error.generic")}</p>
            <Button variant="outline" onClick={() => void client.invalidateQueries({ queryKey })}>
              {t("common.retry")}
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-y border-border py-3">
              <span className="text-sm">
                {available ? t("common.enabled") : t("common.disabled")}
              </span>
              <Button
                variant={link?.enabled ? "outline" : "default"}
                disabled={pending || (status !== "active" && !link?.enabled)}
                onClick={() => void toggle()}
              >
                {pending
                  ? t("common.loading")
                  : link?.enabled
                    ? t("share.disable")
                    : t("share.enable")}
              </Button>
            </div>
            {status !== "active" && (
              <p className="text-sm text-warning">{t("share.activateFirst")}</p>
            )}
            {guestSources &&
              (guestSources.shared === 0 ? (
                <p
                  role="alert"
                  className="rounded-md bg-warning/10 p-3 text-xs leading-5 text-warning"
                >
                  {t("share.noGuestSources")}
                </p>
              ) : (
                <p className="text-xs leading-5 text-muted-foreground">
                  {fill(t("share.guestSources"), guestSources)}
                </p>
              ))}
            {available && url && (
              <>
                <div ref={qr} className="mx-auto w-fit">
                  <QRCodeSVG
                    value={url}
                    size={224}
                    level="M"
                    marginSize={4}
                    bgColor="var(--qr-paper)"
                    fgColor="var(--qr-ink)"
                    title={t("share.qr")}
                  />
                </div>
                <p className="break-all rounded-md border border-border bg-panel p-3 text-xs">
                  {url}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(url)
                        .then(() => toast.success(t("common.copied")))
                        .catch(() => toast.error(t("error.generic")))
                    }
                  >
                    <Copy />
                    {t("share.copy")}
                  </Button>
                  <Button variant="outline" onClick={downloadPng}>
                    <Download />
                    {t("share.downloadPng")}
                  </Button>
                  <Button variant="outline" onClick={downloadSvg}>
                    <Download />
                    {t("share.downloadSvg")}
                  </Button>
                  <Button asChild variant="ghost">
                    <a href={url} target="_blank" rel="noreferrer">
                      <ExternalLink />
                      {t("share.open")}
                    </a>
                  </Button>
                </div>
                <p className="text-xs leading-5 text-muted-foreground">{t("share.notice")}</p>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
