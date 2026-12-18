import React from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Chặn lỗi render để một modal hỏng không làm trắng cả triều đại.
 * Người chơi vẫn có thể tải lại hoặc xuất tệp lưu trước khi mất tiến trình.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Giữ log để còn lần ra nguyên nhân khi chạy thật trên thiết bị.
    console.error('[Đế Vương Chi Lộ] Lỗi giao diện:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="min-h-screen w-full bg-lacquer-deep flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg rounded-lg border border-gold/70 bg-lacquer p-5 sm:p-7 space-y-4 shadow-[var(--shadow-imperial)]">
          <div>
            <div className="text-xs font-mono-num text-gold">Triều đình gặp sự cố</div>
            <h1 className="font-display text-xl font-bold text-parchment mt-1">
              Ngự án bị rối — cần khởi động lại
            </h1>
          </div>

          <p className="text-sm text-muted leading-relaxed">
            Một màn hình không tải được. Tiến trình tháng gần nhất vẫn nằm trong bản lưu tự động
            trên thiết bị này, nên tải lại trang là có thể tiếp tục triều đại.
          </p>

          <pre className="max-h-32 overflow-auto rounded border border-bronze/60 bg-lacquer-ink p-2.5 text-xs text-negative whitespace-pre-wrap break-words">
            {error.message}
          </pre>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[46px] w-full rounded border border-gold bg-gradient-to-r from-crimson to-[#531313] px-4 py-2 font-display font-semibold text-gold-pale hover:border-gold-bright active:scale-[0.97] transition-transform"
            >
              Tải lại và tiếp tục
            </button>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="min-h-[46px] w-full rounded border border-bronze/70 bg-lacquer-ink px-4 py-2 text-sm text-parchment hover:border-gold/70"
            >
              Thử hiển thị lại
            </button>
          </div>
        </div>
      </div>
    );
  }
}
