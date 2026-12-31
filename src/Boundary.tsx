import { Component, type ReactNode } from "react";
import { LINK } from "./lib";

/** Shows a way back when a page breaks, such as at a mistyped address. */
export class Boundary extends Component<
  { children: ReactNode },
  { broken: boolean }
> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-6xl content-start gap-4 px-4 pt-12 md:px-8">
        <h1 className="wide text-4xl md:text-6xl">This page did not open</h1>
        <p className="max-w-xl text-lg text-soft">
          The address may be mistyped, or something went wrong here.{" "}
          <a href="#/" className={LINK}>
            Check one thing
          </a>
        </p>
      </div>
    );
  }
}
