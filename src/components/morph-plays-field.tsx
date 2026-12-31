import { MORPH_PLAYS } from "@/constants/morph-options";
import { useMorphPlaylistPlays } from "../hooks/useMorphPlaylistPlays";
import { useNumberInput, wholeNumberRules } from "../hooks/useNumberInput";
import { PlaysInput, PlaysLabel } from "./morph-app.styled";

const RULES = wholeNumberRules(MORPH_PLAYS.min, MORPH_PLAYS.max);

/** A setting of the whole playlist, so it sits apart from the open dream's. */
export function MorphPlaysField() {
  const { plays, setPlays } = useMorphPlaylistPlays();
  const input = useNumberInput(
    plays ?? MORPH_PLAYS.min,
    (next) => void setPlays(next),
    RULES,
  );
  const loading = plays === undefined;

  return (
    <PlaysLabel title="For the whole playlist, where it is called Loops. Dreams with Loop off play once.">
      Play each dream
      <PlaysInput
        {...input}
        value={loading ? "" : input.value}
        disabled={loading}
        aria-label="Times to play each dream"
      />
      times
    </PlaysLabel>
  );
}
