import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <main role="alert">页面暂时无法显示，请<a href="/">重新加载</a>。</main>
      : this.props.children;
  }
}
