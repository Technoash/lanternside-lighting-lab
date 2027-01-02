// Things to do at set moments, in seconds from now. Each is started on time, whatever the one before is still doing.
import type { Lab } from "lab";

export type Moment = readonly [seconds: number, what: () => unknown];

/** Do each at its moment. Ends when the last one has. */
export const timeline = async (
  lab: Pick<Lab, "seconds" | "together">,
  moments: readonly Moment[],
): Promise<void> => {
  await lab.together(
    ...moments.map(([at, what]) => async () => {
      if (at > 0) await lab.seconds(at);
      await what();
    }),
  );
};
