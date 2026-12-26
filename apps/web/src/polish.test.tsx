import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CharacterPanel } from "./CharacterPanel";
import { DEFAULT_ROSTER } from "./characters";
import { EditButton } from "./EditButton";
import { PresetChips } from "./PresetChips";
import { PresetPanel } from "./PresetPanel";

const noop = vi.fn<() => void>();

describe("pressable rows", () => {
  it("character rows press down like every other button", () => {
    const html = renderToStaticMarkup(
      <CharacterPanel
        roster={DEFAULT_ROSTER}
        active={null}
        onSwitch={noop}
        onNew={noop}
        onEdit={noop}
        onNewVariable={noop}
        onEditVariable={noop}
      />,
    );
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*class="press /u);
  });

  it("preset rows press down like every other button", () => {
    const html = renderToStaticMarkup(
      <PresetPanel
        presets={[{ name: "Sword", formula: "1d8+3", scope: "character" }]}
        onRoll={noop}
        onNew={noop}
        onEdit={noop}
      />,
    );
    expect(html).toMatch(/<button[^>]*class="press [^"]*"[^>]*>(?:<[^>]+>)*Sword/u);
  });
});

describe("hints", () => {
  it("the edit button shows its label in a real tooltip, not a native title", () => {
    const html = renderToStaticMarkup(<EditButton label="Edit Thalia" onClick={noop} />);
    expect(html).not.toContain("title=");
    expect(html).toMatch(/role="tooltip"[^>]*>Edit Thalia</u);
  });

  it("a preset chip shows its formula on the button, with no hover needed", () => {
    const html = renderToStaticMarkup(
      <PresetChips
        presets={[{ name: "Sword", formula: "1d8+3", scope: "character" }]}
        active={null}
        onRoll={noop}
        onNew={noop}
        onEditVariable={noop}
      />,
    );
    expect(html).toMatch(/<button[^>]*>(?:<[^>]+>)*Sword (?:<[^>]+>)*1d8\+3</u);
  });
});
