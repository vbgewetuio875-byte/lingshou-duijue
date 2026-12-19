/**
 * 闯关的经验和种族经验。
 * 曲线是中速组：到达等级 L 的累计经验 = L 的 power 次方。1 级开局的累计经验是 1。
 * 打倒一只对手，队伍里每只灵兽都获得 floor(种族经验 × 对手等级 / divisor)，至少 1。
 * 没上场的、已经倒下的也拿同样的一份，不按人数平分。倒下的升级后体力仍是 0。
 *
 * baseExp 没写到的灵兽用 defaultBaseExp。这些数都是占位，方便你改成长速度。
 */

export const expCurve = {
  id: 'medium-fast',
  power: 3,
  divisor: 7,
}

export const defaultBaseExp = 60

export const baseExpBySpecies: Record<string, number> = {
  fox: 60,
  koi: 60,
  deer: 62,
  bird: 58,
  boulder: 64,
  cat: 60,
  tianshen: 70,
  patient: 70,
  gugu: 68,
}
