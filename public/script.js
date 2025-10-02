// Socket.io 连接
const socket = io();

// 游戏状态
let gameState = {
    roomId: null,
    myColor: null,
    playerName: null,
    board: Array(15).fill(null).map(() => Array(15).fill(0)),
    currentPlayer: 1,
    gameStarted: false,
    winner: null
};

// Canvas 元素
const canvas = document.getElementById('gameBoard');
const ctx = canvas.getContext('2d');

// 棋盘配置
const BOARD_SIZE = 15;
const CELL_SIZE = canvas.width / (BOARD_SIZE + 1);
const PIECE_RADIUS = CELL_SIZE * 0.4;

// DOM 元素
const elements = {
    // 房间控制
    roomControl: document.getElementById('roomControl'),
    playerNameInput: document.getElementById('playerName'),
    createRoomBtn: document.getElementById('createRoomBtn'),
    roomIdInput: document.getElementById('roomIdInput'),
    joinRoomBtn: document.getElementById('joinRoomBtn'),

    // 房间信息
    roomInfo: document.getElementById('roomInfo'),
    currentRoomId: document.getElementById('currentRoomId'),
    playerRole: document.getElementById('playerRole'),
    playersList: document.getElementById('playersList'),

    // 游戏状态
    gameStatus: document.getElementById('gameStatus'),
    currentTurn: document.getElementById('currentTurn'),
    restartBtn: document.getElementById('restartBtn'),

    // 聊天
    chatBox: document.getElementById('chatBox'),
    chatMessages: document.getElementById('chatMessages'),
    chatInput: document.getElementById('chatInput'),
    sendChatBtn: document.getElementById('sendChatBtn'),

    // 胜利消息
    winnerMessage: document.getElementById('winnerMessage'),
    winnerText: document.getElementById('winnerText'),
    newGameBtn: document.getElementById('newGameBtn')
};

// ==================== 初始化 ====================

// 绘制棋盘
function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 背景
    ctx.fillStyle = '#f0e6d2';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 网格线
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;

    for (let i = 0; i < BOARD_SIZE; i++) {
        // 横线
        ctx.beginPath();
        ctx.moveTo(CELL_SIZE, CELL_SIZE * (i + 1));
        ctx.lineTo(CELL_SIZE * BOARD_SIZE, CELL_SIZE * (i + 1));
        ctx.stroke();

        // 竖线
        ctx.beginPath();
        ctx.moveTo(CELL_SIZE * (i + 1), CELL_SIZE);
        ctx.lineTo(CELL_SIZE * (i + 1), CELL_SIZE * BOARD_SIZE);
        ctx.stroke();
    }

    // 天元和星位
    const starPoints = [
        [3, 3], [3, 11], [7, 7], [11, 3], [11, 11]
    ];

    ctx.fillStyle = '#000';
    starPoints.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(CELL_SIZE * (x + 1), CELL_SIZE * (y + 1), 4, 0, Math.PI * 2);
        ctx.fill();
    });
}

// 绘制棋子
function drawPiece(row, col, color) {
    const x = CELL_SIZE * (col + 1);
    const y = CELL_SIZE * (row + 1);

    // 棋子阴影
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    // 绘制棋子
    ctx.beginPath();
    ctx.arc(x, y, PIECE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = color === 1 ? '#000' : '#fff';
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 重置阴影
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
}

// 重绘整个棋盘
function redrawBoard() {
    drawBoard();
    for (let row = 0; row < BOARD_SIZE; row++) {
        for (let col = 0; col < BOARD_SIZE; col++) {
            if (gameState.board[row][col] !== 0) {
                drawPiece(row, col, gameState.board[row][col]);
            }
        }
    }
}

// ==================== 事件监听 ====================

// 创建房间
elements.createRoomBtn.addEventListener('click', () => {
    const playerName = elements.playerNameInput.value.trim() || '玩家1';
    gameState.playerName = playerName;
    socket.emit('createRoom', { playerName });
});

// 加入房间
elements.joinRoomBtn.addEventListener('click', () => {
    const roomId = elements.roomIdInput.value.trim().toUpperCase();
    const playerName = elements.playerNameInput.value.trim() || '玩家2';

    if (!roomId) {
        alert('请输入房间号');
        return;
    }

    gameState.playerName = playerName;
    socket.emit('joinRoom', { roomId, playerName });
});

// 棋盘点击事件
canvas.addEventListener('click', (e) => {
    if (!gameState.gameStarted || gameState.winner) {
        return;
    }

    // 计算点击位置
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 转换为棋盘坐标
    const col = Math.round(x / CELL_SIZE) - 1;
    const row = Math.round(y / CELL_SIZE) - 1;

    // 验证坐标
    if (row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE) {
        // 检查是否为空位置
        if (gameState.board[row][col] === 0) {
            // 发送下棋请求
            socket.emit('makeMove', { row, col });
        }
    }
});

// 重新开始游戏
elements.restartBtn.addEventListener('click', () => {
    socket.emit('restartGame');
});

elements.newGameBtn.addEventListener('click', () => {
    socket.emit('restartGame');
});

// 发送聊天消息
function sendChatMessage() {
    const message = elements.chatInput.value.trim();
    if (message) {
        socket.emit('chatMessage', { message });
        elements.chatInput.value = '';
    }
}

elements.sendChatBtn.addEventListener('click', sendChatMessage);

elements.chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendChatMessage();
    }
});

// ==================== Socket 事件处理 ====================

// 房间创建成功
socket.on('roomCreated', (data) => {
    gameState.roomId = data.roomId;
    gameState.myColor = data.player.color;

    // 更新UI
    elements.roomControl.style.display = 'none';
    elements.roomInfo.style.display = 'block';
    elements.gameStatus.style.display = 'block';
    elements.chatBox.style.display = 'block';

    elements.currentRoomId.textContent = data.roomId;
    elements.playerRole.textContent = data.player.color === 1 ? '⚫ 黑棋' : '⚪ 白棋';

    updateRoomState(data.roomState);
});

// 加入房间成功
socket.on('roomJoined', (data) => {
    gameState.roomId = data.roomId;
    gameState.myColor = data.player.color;

    // 更新UI
    elements.roomControl.style.display = 'none';
    elements.roomInfo.style.display = 'block';
    elements.gameStatus.style.display = 'block';
    elements.chatBox.style.display = 'block';

    elements.currentRoomId.textContent = data.roomId;
    elements.playerRole.textContent = data.player.color === 1 ? '⚫ 黑棋' : '⚪ 白棋';

    updateRoomState(data.roomState);
});

// 游戏开始
socket.on('gameStart', (roomState) => {
    gameState.gameStarted = true;
    updateRoomState(roomState);
    updateTurnIndicator();
});

// 下棋完成
socket.on('moveMade', (data) => {
    gameState.board[data.row][data.col] = data.color;
    gameState.currentPlayer = data.currentPlayer;
    gameState.winner = data.winner;

    redrawBoard();
    updateTurnIndicator();

    // 检查胜利
    if (data.winner) {
        showWinner(data.winner);
    }
});

// 游戏重新开始
socket.on('gameRestart', (roomState) => {
    gameState.board = roomState.board;
    gameState.currentPlayer = roomState.currentPlayer;
    gameState.winner = null;
    gameState.gameStarted = roomState.gameStarted;

    redrawBoard();
    updateTurnIndicator();

    elements.winnerMessage.style.display = 'none';
    elements.restartBtn.style.display = 'none';
});

// 玩家离开
socket.on('playerLeft', (data) => {
    updateRoomState(data.roomState);

    if (!data.roomState.gameStarted) {
        elements.currentTurn.textContent = '等待玩家加入...';
        elements.currentTurn.className = 'turn-indicator';
    }
});

// 聊天消息
socket.on('chatMessage', (data) => {
    addChatMessage(data.playerName, data.message);
});

// 错误处理
socket.on('error', (data) => {
    alert(data.message);
});

// ==================== UI 更新函数 ====================

// 更新房间状态
function updateRoomState(roomState) {
    // 更新玩家列表
    elements.playersList.innerHTML = '';
    roomState.players.forEach(player => {
        const playerItem = document.createElement('div');
        playerItem.className = 'player-item';

        const colorDiv = document.createElement('div');
        colorDiv.className = `player-color ${player.color === 1 ? 'black' : 'white'}`;

        const nameDiv = document.createElement('div');
        nameDiv.className = 'player-name';
        nameDiv.textContent = player.name;

        playerItem.appendChild(colorDiv);
        playerItem.appendChild(nameDiv);
        elements.playersList.appendChild(playerItem);
    });

    // 更新游戏状态
    gameState.board = roomState.board;
    gameState.currentPlayer = roomState.currentPlayer;
    gameState.gameStarted = roomState.gameStarted;
    gameState.winner = roomState.winner;

    redrawBoard();
}

// 更新回合指示器
function updateTurnIndicator() {
    if (!gameState.gameStarted) {
        elements.currentTurn.textContent = '等待玩家加入...';
        elements.currentTurn.className = 'turn-indicator';
        return;
    }

    if (gameState.winner) {
        elements.restartBtn.style.display = 'block';
        return;
    }

    const isMyTurn = gameState.currentPlayer === gameState.myColor;
    const currentPlayerName = gameState.currentPlayer === 1 ? '⚫ 黑棋' : '⚪ 白棋';

    if (isMyTurn) {
        elements.currentTurn.textContent = `轮到您了！(${currentPlayerName})`;
        elements.currentTurn.className = 'turn-indicator your-turn';
    } else {
        elements.currentTurn.textContent = `等待对手... (${currentPlayerName})`;
        elements.currentTurn.className = 'turn-indicator opponent-turn';
    }
}

// 显示胜利消息
function showWinner(winner) {
    const winnerName = winner === 1 ? '⚫ 黑棋' : '⚪ 白棋';
    const isWinner = winner === gameState.myColor;

    elements.winnerText.textContent = isWinner ? `🎉 恭喜！您获胜了！` : `😢 ${winnerName}获胜！`;
    elements.winnerMessage.style.display = 'flex';
}

// 添加聊天消息
function addChatMessage(sender, message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chat-message';

    const senderSpan = document.createElement('span');
    senderSpan.className = 'sender';
    senderSpan.textContent = sender + ':';

    const messageText = document.createTextNode(' ' + message);

    messageDiv.appendChild(senderSpan);
    messageDiv.appendChild(messageText);

    elements.chatMessages.appendChild(messageDiv);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// ==================== 初始化棋盘 ====================
drawBoard();
