require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    SlashCommandBuilder,
    REST,
    Routes,
    EmbedBuilder
} = require('discord.js');

const Database = require('better-sqlite3');

const db = new Database('gerente_roxo.db');

db.prepare(`
CREATE TABLE IF NOT EXISTS estoque (
    item TEXT PRIMARY KEY,
    quantidade INTEGER
)
`).run();

db.prepare(`
CREATE TABLE IF NOT EXISTS caixa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    valor INTEGER,
    tipo TEXT,
    motivo TEXT,
    usuario TEXT,
    data TEXT
)
`).run();

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const commands = [

    // ESTOQUE
    new SlashCommandBuilder()
        .setName('entrada')
        .setDescription('Adicionar item no estoque')
        .addStringOption(option =>
            option.setName('item')
                .setDescription('Nome do item')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('quantidade')
                .setDescription('Quantidade')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('saida')
        .setDescription('Remover item do estoque')
        .addStringOption(option =>
            option.setName('item')
                .setDescription('Nome do item')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('quantidade')
                .setDescription('Quantidade')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('estoque')
        .setDescription('Ver estoque atual'),

    // CAIXA
    new SlashCommandBuilder()
        .setName('addcaixa')
        .setDescription('Adicionar dinheiro ao caixa')
        .addIntegerOption(option =>
            option.setName('valor')
                .setDescription('Valor')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('motivo')
                .setDescription('Motivo')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('removercaixa')
        .setDescription('Retirar dinheiro do caixa')
        .addIntegerOption(option =>
            option.setName('valor')
                .setDescription('Valor')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('motivo')
                .setDescription('Motivo')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('caixa')
        .setDescription('Ver saldo do caixa')

].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

(async () => {
    try {

        console.log('🔄 Atualizando comandos...');

        await rest.put(
            Routes.applicationGuildCommands(
                process.env.CLIENT_ID,
                process.env.GUILD_ID
            ),
            { body: commands }
        );

        console.log('✅ Comandos registrados!');

    } catch (error) {
        console.error(error);
    }
})();

client.once('clientReady', () => {
    console.log(`🟣 ${client.user.tag} está online!`);
});

client.on('interactionCreate', async interaction => {

    if (!interaction.isChatInputCommand()) return;

    // ID DO CARGO PERMITIDO
    const cargoPermitido = '1504583822304477301';

    if (!interaction.member.roles.cache.has(cargoPermitido)) {
        return interaction.reply({
            content: '❌ Você não tem permissão.',
            ephemeral: true
        });
    }

    // CANAL DE LOG
    const logChannelId = '1504595108618829874';
    const logChannel = interaction.guild.channels.cache.get(logChannelId);

    // =========================
    // ENTRADA ESTOQUE
    // =========================

    if (interaction.commandName === 'entrada') {

        const item = interaction.options.getString('item');
        const quantidade = interaction.options.getInteger('quantidade');

        const existe = db.prepare(
            'SELECT * FROM estoque WHERE item = ?'
        ).get(item);

        if (existe) {

            db.prepare(
                'UPDATE estoque SET quantidade = quantidade + ? WHERE item = ?'
            ).run(quantidade, item);

        } else {

            db.prepare(
                'INSERT INTO estoque (item, quantidade) VALUES (?, ?)'
            ).run(item, quantidade);
        }

        const embed = new EmbedBuilder()
            .setTitle('📥 Entrada Registrada')
            .setColor('Purple')
            .addFields(
                { name: '📦 Item', value: item, inline: true },
                { name: '🔢 Quantidade', value: `${quantidade}`, inline: true },
                { name: '👤 Responsável', value: `${interaction.user.tag}` }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        if (logChannel) {
            logChannel.send({ embeds: [embed] });
        }
    }

    // =========================
    // SAÍDA ESTOQUE
    // =========================

    if (interaction.commandName === 'saida') {

        const item = interaction.options.getString('item');
        const quantidade = interaction.options.getInteger('quantidade');

        const existe = db.prepare(
            'SELECT * FROM estoque WHERE item = ?'
        ).get(item);

        if (!existe) {
            return interaction.reply({
                content: '❌ Item inexistente.',
                ephemeral: true
            });
        }

        if (existe.quantidade < quantidade) {
            return interaction.reply({
                content: '❌ Estoque insuficiente.',
                ephemeral: true
            });
        }

        db.prepare(
            'UPDATE estoque SET quantidade = quantidade - ? WHERE item = ?'
        ).run(quantidade, item);

        const embed = new EmbedBuilder()
            .setTitle('📤 Saída Registrada')
            .setColor('Red')
            .addFields(
                { name: '📦 Item', value: item, inline: true },
                { name: '🔢 Quantidade', value: `${quantidade}`, inline: true },
                { name: '👤 Responsável', value: `${interaction.user.tag}` }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        if (logChannel) {
            logChannel.send({ embeds: [embed] });
        }
    }

    // =========================
    // ESTOQUE
    // =========================

    if (interaction.commandName === 'estoque') {

        const itens = db.prepare(
            'SELECT * FROM estoque'
        ).all();

        if (itens.length === 0) {
            return interaction.reply('📦 Estoque vazio.');
        }

        let descricao = '';

        itens.forEach(item => {
            descricao += `• ${item.item}: ${item.quantidade}\n`;
        });

        const embed = new EmbedBuilder()
            .setTitle('📦 Estoque Atual')
            .setDescription(descricao)
            .setColor('Purple')
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }

    // =========================
    // ADD CAIXA
    // =========================

    if (interaction.commandName === 'addcaixa') {

        const valor = interaction.options.getInteger('valor');
        const motivo = interaction.options.getString('motivo');

        db.prepare(`
            INSERT INTO caixa
            (valor, tipo, motivo, usuario, data)
            VALUES (?, ?, ?, ?, ?)
        `).run(
            valor,
            'entrada',
            motivo,
            interaction.user.tag,
            new Date().toLocaleString()
        );

        const embed = new EmbedBuilder()
            .setTitle('💰 Entrada no Caixa')
            .setColor('Green')
            .addFields(
                { name: '💵 Valor', value: `R$ ${valor}`, inline: true },
                { name: '📝 Motivo', value: motivo, inline: true },
                { name: '👤 Responsável', value: interaction.user.tag }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        if (logChannel) {
            logChannel.send({ embeds: [embed] });
        }
    }

    // =========================
    // REMOVER CAIXA
    // =========================

    if (interaction.commandName === 'removercaixa') {

        const valor = interaction.options.getInteger('valor');
        const motivo = interaction.options.getString('motivo');

        db.prepare(`
            INSERT INTO caixa
            (valor, tipo, motivo, usuario, data)
            VALUES (?, ?, ?, ?, ?)
        `).run(
            valor,
            'saida',
            motivo,
            interaction.user.tag,
            new Date().toLocaleString()
        );

        const embed = new EmbedBuilder()
            .setTitle('💸 Saída do Caixa')
            .setColor('Red')
            .addFields(
                { name: '💵 Valor', value: `R$ ${valor}`, inline: true },
                { name: '📝 Motivo', value: motivo, inline: true },
                { name: '👤 Responsável', value: interaction.user.tag }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        if (logChannel) {
            logChannel.send({ embeds: [embed] });
        }
    }

    // =========================
    // VER CAIXA
    // =========================

    if (interaction.commandName === 'caixa') {

        const entradas = db.prepare(`
            SELECT SUM(valor) as total
            FROM caixa
            WHERE tipo = 'entrada'
        `).get();

        const saidas = db.prepare(`
            SELECT SUM(valor) as total
            FROM caixa
            WHERE tipo = 'saida'
        `).get();

        const totalEntradas = entradas.total || 0;
        const totalSaidas = saidas.total || 0;

        const saldo = totalEntradas - totalSaidas;

        const embed = new EmbedBuilder()
            .setTitle('💰 Caixa da Facção')
            .setColor('Purple')
            .addFields(
                {
                    name: '📈 Entradas',
                    value: `R$ ${totalEntradas}`,
                    inline: true
                },
                {
                    name: '📉 Saídas',
                    value: `R$ ${totalSaidas}`,
                    inline: true
                },
                {
                    name: '💵 Saldo',
                    value: `R$ ${saldo}`,
                    inline: false
                }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    }

});

client.login(process.env.TOKEN);