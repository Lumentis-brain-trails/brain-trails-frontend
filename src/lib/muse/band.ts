/**
 * The headband's raw signal, a packet at a time, under the name the phone app's
 * modules know it by (`BandPacket` of its `lib/muse/band.ts`). Here the headband is the
 * browser's own (`useMuse`, Web Bluetooth) and a packet is the neurofeedback engine's
 * `EegPacket`: the same four fields, stamped on `performance.now()`.
 */
import type { EegPacket } from "@/lib/neurofeedback/engine";

export type BandPacket = EegPacket;
