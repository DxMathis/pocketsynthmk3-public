// The input reaches this processor only while an explicitly armed vocoder take is active.
class PocketModulatorCapture extends AudioWorkletProcessor {
  process(inputs){
    const channel=inputs[0]?.[0];
    if(channel?.length){
      const block=channel.slice();
      this.port.postMessage({frame:currentFrame,block},[block.buffer]);
    }
    return true;
  }
}
registerProcessor('pocket-modulator-capture',PocketModulatorCapture);
