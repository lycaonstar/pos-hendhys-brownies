import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Bot,
  GripHorizontal,
  Loader2,
  Lock,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'nvidia' | 'fallback' | 'welcome';
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const PUBLIC_API_KEY = (import.meta.env.VITE_PUBLIC_API_KEY ?? '').trim();

const QUICK_PROMPTS: readonly string[] = [
  'Cara buka shift & modal minimal?',
  'Cara input barang masuk retail & barcode?',
  'Cara atur bahan dapur & resep burger?',
  'Cara void pesanan yang salah?',
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome-msg',
  role: 'assistant',
  source: 'welcome',
  content:
    'Halo! Saya Asisten Kasir POS Hendhy\'s Brownies (Mode Panduan Read-Only).\n\nTanyakan apa saja soal cara buka shift, barang masuk retail, bahan dapur & resep burger, scan barcode, atau pesanan.',
};

function buildLocalFallbackReply(question: string): string {
  const q = question.toLowerCase();
  if (q.includes('shift') || q.includes('modal')) {
    return 'Panduan Buka Shift:\n1. Login dengan PIN Kasir.\n2. Pilih Shift Pagi / Sore / Malam.\n3. Isi Modal Awal Kas minimal Rp 500.000.\n4. Tekan "Mulai Shift & Buka Kasir".';
  }
  if (q.includes('burger') || q.includes('dapur') || q.includes('resep') || q.includes('bahan')) {
    return 'Panduan Bahan Dapur & Burger:\n1. Klik menu "Produk" (atau tombol "Stok Masuk" di Kasir).\n2. Di Jalur 2, isi bahan baku dulu di "Tahap 1 • Stok Bahan Dapur".\n3. Atur resep menu di "Tahap 2 • Menu Cafe & Resep".\n4. Di Kasir pilih tab "Cafe · Dapur" lalu tekan Burger -> Bayar.';
  }
  if (q.includes('retail') || q.includes('barcode') || q.includes('scan') || q.includes('barang masuk')) {
    return 'Panduan Retail & Scan Barcode:\n1. Buka menu "Produk" -> klik "+ Catat Barang Masuk Retail".\n2. Isi detail produk (satuan PCS) lalu cetak label barcode.\n3. Di Kasir pilih tab "Retail · Scan" dan scan barcode di kotak "Siap Scan" -> Bayar.';
  }
  return 'Koneksi ke asisten cloud sedang tidak tersedia. Kamu tetap bisa ikuti alur: Login -> Buka Shift (min Rp 500.000) -> Produk (Retail / Bahan Dapur) -> Kasir -> Pesanan.';
}

export function PosAssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const panelRef = useRef<HTMLElement | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
    baseLeft: number;
    baseTop: number;
    panelWidth: number;
    panelHeight: number;
  } | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen, isLoading]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
    };

    const nextHistory = messages
      .filter((m) => m.id !== INITIAL_MESSAGE.id)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/assistant/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(PUBLIC_API_KEY ? { apikey: PUBLIC_API_KEY } : {}),
        },
        body: JSON.stringify({
          message: question,
          history: nextHistory,
        }),
      });

      if (!response.ok) {
        throw new Error('Assistant API error');
      }

      const data = (await response.json()) as {
        ok?: boolean;
        reply?: string;
        source?: 'nvidia' | 'fallback';
      };

      const replyText =
        data.ok && typeof data.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : buildLocalFallbackReply(question);

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          source: data.source ?? 'nvidia',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: buildLocalFallbackReply(question),
          source: 'fallback',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendQuestion(input);
  };

  const handleResetChat = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsDragging(false);
    dragOriginRef.current = null;
    setDragOffset({ x: 0, y: 0 });
  };

  const handleOpen = () => {
    setDragOffset({ x: 0, y: 0 });
    setIsOpen(true);
  };

  const handleHeaderPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    const panel = panelRef.current;
    if (!panel) return;

    const rect = panel.getBoundingClientRect();
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startOffsetX: dragOffset.x,
      startOffsetY: dragOffset.y,
      baseLeft: rect.left - dragOffset.x,
      baseTop: rect.top - dragOffset.y,
      panelWidth: rect.width,
      panelHeight: rect.height,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleHeaderPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;

    const rawX = origin.startOffsetX + (event.clientX - origin.startClientX);
    const rawY = origin.startOffsetY + (event.clientY - origin.startClientY);

    const margin = 8;
    const minX = margin - origin.baseLeft;
    const maxX = window.innerWidth - margin - origin.panelWidth - origin.baseLeft;
    const minY = margin - origin.baseTop;
    const maxY = window.innerHeight - margin - origin.panelHeight - origin.baseTop;

    const clampedX = Math.min(Math.max(rawX, minX), maxX);
    const clampedY = Math.min(Math.max(rawY, minY), maxY);
    setDragOffset({ x: clampedX, y: clampedY });
  };

  const handleHeaderPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    dragOriginRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 md:left-24 z-40 font-sans">
      {isOpen ? (
        <section
          ref={panelRef}
          aria-label="Asisten Kasir POS Hendhy's Brownies"
          style={{
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
          }}
          className={`w-[min(370px,calc(100vw-2rem))] h-[min(520px,calc(100dvh-6rem))] rounded-3xl bg-white border border-[#D8B36A]/45 shadow-[0_24px_64px_-18px_rgba(38,13,78,0.45)] flex flex-col overflow-hidden ${
            isDragging ? 'select-none shadow-[0_28px_72px_-16px_rgba(38,13,78,0.6)]' : ''
          }`}
        >
          {/* Header Mewah (Tekan Tahan & Tarik untuk Geser) */}
          <header
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerUp}
            onPointerCancel={handleHeaderPointerUp}
            title="Tekan tahan & tarik untuk memindahkan posisi"
            className={`px-4 py-3 bg-gradient-to-r from-[#260D4E] via-[#34126B] to-[#260D4E] text-white flex items-center justify-between gap-2 shrink-0 border-b border-[#D8B36A]/30 touch-none select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#D8B36A]/20 border border-[#D8B36A]/55 text-[#F4D996] flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-bold truncate">Asisten Kasir</h2>
                  <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                  <GripHorizontal className="w-3.5 h-3.5 text-white/45 shrink-0" />
                </div>
                <p className="inline-flex items-center gap-1 text-[10.5px] text-[#F4D996] font-medium">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span>Mode Panduan • Tarik Header untuk Geser</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Mulai percakapan baru"
                aria-label="Reset percakapan"
                className="w-8 h-8 rounded-xl text-white/75 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Tutup Asisten Kasir"
                className="w-8 h-8 rounded-xl text-white/75 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Daftar Pesan */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 bg-[#F8F7FC]">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-[#6D28D9] text-white rounded-br-md shadow-xs'
                        : 'bg-white text-[#1F1633] border border-[#E9E4F5] rounded-bl-md shadow-xs'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-white border border-[#E9E4F5] text-xs text-[#6B6080]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6D28D9]" />
                  <span>Menyiapkan panduan...</span>
                </div>
              </div>
            )}

            {/* Pertanyaan Cepat */}
            {messages.length <= 1 && !isLoading && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt)}
                    className="text-left px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3E8FF] border border-[#E9E4F5] hover:border-[#6D28D9]/40 text-[11px] font-medium text-[#5B21B6] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Pertanyaan */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white border-t border-[#E9E4F5] flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanya cara pakai POS..."
              maxLength={400}
              disabled={isLoading}
              className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] text-xs sm:text-sm text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none focus:border-[#6D28D9] focus:bg-white transition-colors"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Kirim pertanyaan"
              className="w-10 h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Buka Asisten Kasir AI"
          className="group inline-flex items-center gap-2 h-11 pl-3.5 pr-4 rounded-full bg-gradient-to-r from-[#260D4E] to-[#3B1578] hover:from-[#34126B] hover:to-[#4C1D95] text-white border border-[#D8B36A]/55 shadow-[0_12px_30px_-8px_rgba(38,13,78,0.55)] transition-all active:scale-95"
        >
          <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-[#D8B36A]/20 text-[#F4D996]">
            <MessageCircleQuestion className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#10B981] ring-2 ring-[#260D4E]" />
          </span>
          <span className="text-xs font-bold tracking-wide">Asisten Kasir</span>
          <Sparkles className="w-3.5 h-3.5 text-[#F4D996] opacity-85 group-hover:opacity-100" />
        </button>
      )}
    </div>
  );
}
