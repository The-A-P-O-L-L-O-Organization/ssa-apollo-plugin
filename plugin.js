import Plugin from '../../../src/core/Plugin.js';

export default class SsaPlugin extends Plugin {
  static id = 'ssa';
  static version = '1.1.0';
  static dependencies = [];

  async onEnable() {
    await this._loadCommands();
    await this._loadEvents();
  }

  async onDisable() {
    this._unloadCommands();
    this._unloadEvents();
  }
}
