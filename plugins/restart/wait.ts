/** Waits for the right moment, or gives the problem that is in the way. */
export async function waitUntil(
  isTime: () => Promise<boolean>,
  findProblem: () => Promise<string | undefined>,
  pause: () => Promise<void>,
): Promise<string | undefined> {
  for (;;) {
    while (!(await isTime())) await pause();
    const problem = await findProblem();
    // That took a moment, and a session can be working by now.
    if (problem !== undefined || (await isTime())) return problem;
  }
}
