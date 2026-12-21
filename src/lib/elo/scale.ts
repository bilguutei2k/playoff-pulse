// The 548 rating on the Elo scale. A change of units for display, nothing more: the
// published full-strength rating is points per game against an average team, and an Elo
// scale is easier to read. Nothing here estimates anything, and no forecast, seal or record
// reads it (tests/elo-isolation.test.ts). It is not an Elo system: no Elo update rule
// produces the number, so the site calls it the "548 rating", never "548 Elo".
//
// Why 22. An Elo scale is defined by its curve: a team d points ahead wins with probability
// 1 / (1 + 10^(-d/400)). A team expected to win by m points, when final margins vary around
// that by an SD of s, wins with probability Phi(m / s). At s = 12.99 (11.04 / 0.85, the
// calibrated margin scale registered for v2c) the least-squares match of the two curves over
// gaps up to 15 points is 22.0 Elo per point; over gaps up to 10 or 30 points it is 21.7 or
// 22.7. So 22 is a rounded unit conversion, chosen once and fixed. It is not refitted, and it
// is not the published model's own scale (at 11.04 the same match gives about 26).

/** Elo points for one point per game. */
export const ELO_PER_POINT = 22;

/** An average team at full strength. */
export const ELO_AVERAGE = 1500;

/** 1500 + 22 × points, unrounded. */
export function toElo(points: number): number {
  if (!Number.isFinite(points)) throw new Error(`Not a rating: ${points}`);
  return ELO_AVERAGE + ELO_PER_POINT * points;
}

/** The whole number the site prints. */
export function eloRounded(points: number): number {
  return Math.round(toElo(points));
}

/** The team block of a row-major size × size covariance is usable: right length, all finite. */
function usable(cov: readonly number[], size: number, teams: number): boolean {
  return teams > 0 && teams <= size && cov.length === size * size && cov.every(Number.isFinite);
}

/**
 * Each team's rating SD against the league average, in points, in the covariance's team
 * order: sqrt(C_ii − 2·mean_j C_ij + mean_jk C_jk) over the first `teams` rows and columns.
 * Part of the model's uncertainty is shared by every team; it cancels when teams are
 * compared, so the plain SD (sqrt of C_ii) would overstate how unsure a rating is.
 * Null when the matrix is not usable or a variance comes out negative.
 */
export function relativeSds(cov: readonly number[], size: number, teams: number): number[] | null {
  if (!usable(cov, size, teams)) return null;
  const at = (i: number, j: number) => cov[i * size + j];
  const rowMeans = Array.from({ length: teams }, (_, i) => {
    let sum = 0;
    for (let j = 0; j < teams; j += 1) sum += at(i, j);
    return sum / teams;
  });
  const grandMean = rowMeans.reduce((sum, value) => sum + value, 0) / teams;
  const variances = rowMeans.map((rowMean, i) => at(i, i) - 2 * rowMean + grandMean);
  return variances.every((variance) => variance >= 0) ? variances.map(Math.sqrt) : null;
}

/** The mean, over every pair of teams, of the SD of their rating difference, in points. Null as above. */
export function meanPairSd(cov: readonly number[], size: number, teams: number): number | null {
  if (!usable(cov, size, teams) || teams < 2) return null;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < teams; i += 1) {
    for (let j = i + 1; j < teams; j += 1) {
      const variance = cov[i * size + i] + cov[j * size + j] - 2 * cov[i * size + j];
      if (variance < 0) return null;
      sum += Math.sqrt(variance);
      pairs += 1;
    }
  }
  return sum / pairs;
}
