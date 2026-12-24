import { expect, it } from 'vitest';
import { CommandRecorder } from '../../src/replay/CommandRecorder';

it('keeps what the match was set up with, so that a replay plays the same one', () => {
  const recorder = new CommandRecorder();
  const setup = { map: 3, minerals: 200, win: 'destroy', survival: false, plan: '12-pool/' };
  recorder.startRecording(7, 2, 1, setup);
  expect(CommandRecorder.fromJSON(recorder.toJSON())).toEqual({ version: 2, seed: 7, difficulty: 2, faction: 1, setup, frames: [] });
});
