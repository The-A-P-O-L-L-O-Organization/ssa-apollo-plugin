import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { updateGuildData, getGuildData } from '../../../src/utils/db.js';

const DEFAULT_THRESHOLD_MS = 12 * 60 * 60 * 1000;

export default {
  data: new SlashCommandBuilder()
    .setName('ssa')
    .setDescription('Configure SSA channel revival pings')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Monitor a channel for revival pings')
        .addChannelOption(o => o.setName('channel').setDescription('Channel to monitor').setRequired(true))
        .addRoleOption(o => o.setName('role').setDescription('Role to ping on revival').setRequired(true))
        .addIntegerOption(o => o.setName('hours').setDescription('Hours of silence before pinging').setRequired(false).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Stop monitoring a channel')
        .addChannelOption(o => o.setName('channel').setDescription('Channel to stop monitoring').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('List all monitored channels')
    ),
  name: 'ssa',
  category: 'ssa',

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;
    const channel = interaction.options.getChannel('channel');

    switch (sub) {
      case 'set': {
        const role = interaction.options.getRole('role');
        const hours = interaction.options.getInteger('hours') || 12;
        const threshold = hours * 60 * 60 * 1000;

        await updateGuildData('ssa', guildId, data => {
          if (!data.monitored) data.monitored = {};
          if (!data.lastActivity) data.lastActivity = {};
          data.monitored[channel.id] = { roleId: role.id, threshold };
          return data;
        });

        const embed = new EmbedBuilder()
          .setColor(0x00FF00)
          .setTitle('SSA — Channel Added')
          .setDescription(`Monitoring ${channel} for revival pings.`)
          .addFields(
            { name: 'Role', value: `${role}`, inline: true },
            { name: 'Quiet Threshold', value: `${hours} hour${hours === 1 ? '' : 's'}`, inline: true }
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed], ephemeral: true });
      }

      case 'remove': {
        const data = await getGuildData('ssa', guildId);
        if (!data.monitored || !data.monitored[channel.id]) {
          return interaction.reply({ content: `${channel} is not being monitored.`, ephemeral: true });
        }

        await updateGuildData('ssa', guildId, d => {
          if (d.monitored) delete d.monitored[channel.id];
          if (d.lastActivity) delete d.lastActivity[channel.id];
          return d;
        });

        return interaction.reply({ content: `Stopped monitoring ${channel}.`, ephemeral: true });
      }

      case 'list': {
        const data = await getGuildData('ssa', guildId);
        const monitored = data.monitored || {};

        if (Object.keys(monitored).length === 0) {
          return interaction.reply({ content: 'No channels are being monitored.', ephemeral: true });
        }

        const lines = Object.entries(monitored).map(([chId, cfg]) => {
          const thresholdHrs = Math.round(cfg.threshold / 3600000);
          return `<#${chId}> → <@&${cfg.roleId}> (${thresholdHrs}h quiet)`;
        });

        const embed = new EmbedBuilder()
          .setColor(0x00BFFF)
          .setTitle('SSA — Monitored Channels')
          .setDescription(lines.join('\n'))
          .setTimestamp();

        return interaction.reply({ embeds: [embed], ephemeral: true });
      }
    }
  }
};
