import { Component, type ReactNode } from "react";

/** Shows a way back when a page breaks, such as at a mistyped address. */
export class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">This page did not open</h1>
        <p className="mt-3 max-w-xl text-lg text-stone-700">
          The address may be mistyped, or something went wrong here.{" "}
          <a href="#/" className="font-semibold underline underline-offset-2">
            Check one thing
          </a>
        </p>
      </>
    );
  }
}
