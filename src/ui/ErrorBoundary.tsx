import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * The last wall between a drawing fault and an empty screen.
 *
 * A corner unit with no front to hang left a zero-length edge in the geometry, the draw threw, React unmounted the
 * whole tree and the page went white with no message on it - and because the same project was saved as «current»,
 * every reload did it again. Whatever goes wrong inside the drawing, the shell stays on screen and he gets a way
 * back to a project that opens.
 */
interface Props { children: ReactNode }
interface State { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept for the console: the message on screen is Arabic and short, the stack is for whoever reads it next.
    console.error('drawing failed', error, info.componentStack);
  }

  private back = (): void => {
    const store = (window as unknown as { __store?: { recover(): Promise<boolean> } }).__store;
    void store?.recover().then(() => this.setState({ error: null }));
  };

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div dir="rtl" data-testid="crash-screen" style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#24303a' }}>
        <h2 style={{ margin: '0 0 8px' }}>حصلت مشكلة في الرسم</h2>
        <p style={{ margin: '0 0 8px' }}>شغلك المحفوظ زي ما هو - المشكلة في الرسم على الشاشة، مش في الملف.</p>
        <p style={{ margin: '0 0 16px', fontSize: 13, opacity: 0.75 }}>{this.state.error.message}</p>
        <button type="button" onClick={this.back} style={{ padding: '12px 18px', fontSize: 16, borderRadius: 10, border: '1px solid #24303a', background: '#f1efea' }}>
          ارجع لآخر مشروع بيفتح
        </button>
      </div>
    );
  }
}
