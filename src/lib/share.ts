import { toast } from 'sonner';

export interface ShareCholiTarget {
  _id?: string;
  sku: string;
  name: string;
  rentalPricePerEvent?: number;
}

/**
 * Universal Share Helper:
 * - On Mobile: Opens native sharing options (WhatsApp, Instagram, Messages, etc.).
 * - On Laptop / Desktop: Copies only the choli details link to the clipboard (no download).
 */
export async function shareCholiLink(choli: ShareCholiTarget) {
  if (typeof window === 'undefined') return;

  const choliId = choli._id || choli.sku;
  const url = `${window.location.origin}/choli/${encodeURIComponent(choliId)}`;
  const title = `${choli.name} - ShreeSakhi Boutique`;
  const text = `Explore "${choli.name}" (${choli.sku}) available for rent at ShreeSakhi Boutique! Rental Rate: ₹${(choli.rentalPricePerEvent ?? 0).toLocaleString('en-IN')}.`;

  // Detect mobile device
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  // 1. On Mobile: Open native sharing option
  if (isMobile && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title,
        text,
        url,
      });
      return;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        // User closed the share drawer
        return;
      }
    }
  }

  // 2. On Laptop / Desktop: Only copy details link to clipboard (NO download)
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Choli details link copied to clipboard!');
      return;
    } catch {
      // Fallback below
    }
  }

  // Fallback copy for desktop
  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    toast.success('Choli details link copied to clipboard!');
  } catch {
    toast.info(`Choli details link: ${url}`);
  }
}
