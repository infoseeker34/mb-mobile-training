/**
 * jest-expo's React Native test environment, plus a per-file time zone.
 *
 * A test file that depends on the device time zone puts `@jest-timezone <IANA name>` in its first
 * docblock. Setting `process.env.TZ` from inside a test only reaches Jest's copy of `process`, and a
 * worker reused for the next file keeps the previous zone, so the zone is set on the real process
 * here, before each such file, and put back afterwards.
 */
const RNEnvironment = require('react-native/jest/react-native-env.js');

class TimezoneEnvironment extends RNEnvironment {
  constructor(config, context) {
    super(config, context);
    const pragma = context && context.docblockPragmas && context.docblockPragmas['jest-timezone'];
    this.timezone = Array.isArray(pragma) ? pragma[0] : pragma;
    if (this.timezone) {
      this.previousTimezone = process.env.TZ;
      process.env.TZ = this.timezone;
    }
  }

  async teardown() {
    if (this.timezone) {
      if (this.previousTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = this.previousTimezone;
    }
    await super.teardown();
  }
}

module.exports = TimezoneEnvironment;
