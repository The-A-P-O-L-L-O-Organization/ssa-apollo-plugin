import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { updateGuildData, getGuildData } from '../../../../src/utils/db.js';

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
    )
    .addSubcommand(sub =>
      sub
        .setName('watchuser')
        .setDescription('Ping role every time a specific user speaks in a channel')
        .addChannelOption(o => o.setName('channel').setDescription('Channel to watch').setRequired(true))
        .addUserOption(o => o.setName('user').setDescription('User to watch for').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('unwatchuser')
        .setDescription('Stop watching a specific user in a channel')
        .addChannelOption(o => o.setName('channel').setDescription('Channel to stop watching').setRequired(true))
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
          if (cfg.notifyUser) {
            return `<#${chId}> → <@&${cfg.roleId}> (watching <@${cfg.notifyUser}>)`;
          }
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

      case 'watchuser': {
        const user = interaction.options.getUser('user');
        const data = await getGuildData('ssa', guildId);
        const cfg = (data.monitored || {})[channel.id];
        if (!cfg) {
          return interaction.reply({ content: `${channel} is not monitored. Set it up with \`/ssa set\` first.`, ephemeral: true });
        }

        await updateGuildData('ssa', guildId, d => {
          if (!d.monitored) d.monitored = {};
          if (!d.monitored[channel.id]) d.monitored[channel.id] = cfg;
          d.monitored[channel.id].notifyUser = user.id;
          return d;
        });

        const embed = new EmbedBuilder()
          .setColor(0x00FF00)
          .setTitle('SSA — User Watcher Added')
          .setDescription(`Will ping <@&${cfg.roleId}> every time ${user} speaks in ${channel}.`)
          .setTimestamp();

        return interaction.reply({ embeds: [embed], ephemeral: true });
      }

      case 'unwatchuser': {
        const data = await getGuildData('ssa', guildId);
        const cfg = (data.monitored || {})[channel.id];
        if (!cfg || !cfg.notifyUser) {
          return interaction.reply({ content: `No user watcher set for ${channel}.`, ephemeral: true });
        }

        await updateGuildData('ssa', guildId, d => {
          if (d.monitored && d.monitored[channel.id]) {
            delete d.monitored[channel.id].notifyUser;
          }
          return d;
        });

        const embed = new EmbedBuilder()
          .setColor(0xFFA500)
          .setTitle('SSA — User Watcher Removed')
          .setDescription(`Stopped watching users in ${channel}. Revival threshold pings still active.`)
          .setTimestamp();

        return interaction.reply({ embeds: [embed], ephemeral: true });
      }
    }
  }
};
