import type { ReactElement } from "react";

import { BigRoll } from "./BigRoll";
import type { Entry } from "./Result";
import type { OddsSwitch } from "./RollTools";
import { RollTools } from "./RollTools";
import { Button } from "./ui";

export function RollExtras({
  newest,
  older,
  odds,
  onOdds,
  onBack,
}: OddsSwitch & {
  newest: Entry;
  older: Entry | undefined;
  onBack: () => void;
}): ReactElement {
  if (!older) return <RollTools entry={newest} odds={odds} onOdds={onOdds} />;
  return (
    <section aria-label="Earlier roll" data-earlier-roll="" className="roll-log-big">
      <BigRoll key={older.id} entry={older} fresh={false} odds={odds} />
      <RollTools entry={older} odds={odds} onOdds={onOdds}>
        <Button
          type="button"
          onClick={onBack}
          variant="outline"
          size="sm"
          className="bg-ground hover:bg-ground"
        >
          Back to latest
        </Button>
      </RollTools>
    </section>
  );
}
