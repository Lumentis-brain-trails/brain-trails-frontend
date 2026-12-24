/**
 * The one host clock of a session, under the name the phone app's modules know it by.
 *
 * Here it is `performance.now()`: the clock the run's markers are stamped on
 * (`runLog.ts`), the headband's packets arrive on (`EegPacket.hostMs`) and the live
 * room's windows are placed on (`usePositionFeed`). The phone app's is wall time, for
 * a reason of its own (its games run in a web view with another `performance`); what
 * matters on both sides is that packets, windows and markers share one.
 */
export function hostNow(): number {
  return performance.now();
}
