import { EmbedBuilder } from 'discord.js';
import { getGuildData, updateGuildData } from '../../../../src/utils/db.js';

export default {
  name: 'messageCreate',
  once: false,

  async execute(message, client) {
    if (message.author.bot) return;
    if (!message.guild) return;

    const guildId = message.guild.id;
    const channelId = message.channel.id;

    const data = await getGuildData('ssa', guildId);
    const monitored = data.monitored || {};
    const cfg = monitored[channelId];
    if (!cfg) return;

    if (cfg.notifyUser && message.author.id === cfg.notifyUser) {
      const embed = new EmbedBuilder()
        .setColor(0x00BFFF)
        .setTitle('User Speaking')
        .setDescription(`${message.author} sent a message in ${message.channel}`)
        .addFields(
          { name: 'User', value: `${message.author}`, inline: true },
          { name: 'Message', value: `[Jump!](${message.url})`, inline: true }
        )
        .setTimestamp();

      await message.channel.send({ content: `<@&${cfg.roleId}>`, embeds: [embed] });
      return;
    }

    const lastActivity = data.lastActivity || {};
    const lastTime = lastActivity[channelId] || 0;
    const now = Date.now();

    if (lastTime > 0 && (now - lastTime) >= cfg.threshold) {
      const diff = now - lastTime;
      const hrs = Math.round(diff / 3600000);
      const label = hrs >= 24 ? `${Math.round(hrs / 24)} days` : `${hrs} hours`;

      const embed = new EmbedBuilder()
        .setColor(0x00BFFF)
        .setTitle('Channel Revival')
        .setDescription(`${message.channel} was quiet for **${label}**!`)
        .addFields(
          { name: 'Revived by', value: `${message.author}`, inline: true },
          { name: 'Message', value: `[Jump!](${message.url})`, inline: true }
        )
        .setTimestamp();

      await message.channel.send({ content: `<@&${cfg.roleId}>`, embeds: [embed] });
    }

    await updateGuildData('ssa', guildId, d => {
      if (!d.lastActivity) d.lastActivity = {};
      d.lastActivity[channelId] = now;
      return d;
    });
  }
};
