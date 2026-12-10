import { Component } from "react";

export default class SectionErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Dashboard section failed to render:", error, errorInfo);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <section className="dashboard-wait" role="alert">
        <strong>Bagian dashboard tidak dapat ditampilkan.</strong>
        <span>{this.state.error.message || "Terjadi kesalahan saat menampilkan data."}</span>
        <button className="button button-outline" type="button" onClick={() => this.setState({ error: null })}>
          Coba lagi
        </button>
      </section>
    );
  }
}
