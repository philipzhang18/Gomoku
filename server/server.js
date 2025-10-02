const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

// 静态文件服务
app.use(express.static(path.join(__dirname, '../public')));

// 房间管理
const rooms = new Map();

// 房间类
class Room {
  constructor(roomId) {
    this.roomId = roomId;
    this.players = []; // 最多2个玩家
    this.board = Array(15).fill(null).map(() => Array(15).fill(0)); // 15x15棋盘，0=空，1=黑，2=白
    this.currentPlayer = 1; // 1=黑棋，2=白棋
    this.gameStarted = false;
    this.winner = null;
  }

  // 添加玩家
  addPlayer(playerId, playerName) {
    if (this.players.length >= 2) {
      return { success: false, message: '房间已满' };
    }

    const playerColor = this.players.length === 0 ? 1 : 2; // 第一个玩家是黑棋
    const player = {
      id: playerId,
      name: playerName,
      color: playerColor
    };

    this.players.push(player);

    if (this.players.length === 2) {
      this.gameStarted = true;
    }

    return { success: true, player };
  }

  // 移除玩家
  removePlayer(playerId) {
    const index = this.players.findIndex(p => p.id === playerId);
    if (index !== -1) {
      this.players.splice(index, 1);
      this.gameStarted = false;
      this.resetBoard();
    }
  }

  // 下棋
  makeMove(playerId, row, col) {
    // 验证玩家
    const player = this.players.find(p => p.id === playerId);
    if (!player) {
      return { success: false, message: '玩家不在房间内' };
    }

    // 验证游戏状态
    if (!this.gameStarted) {
      return { success: false, message: '游戏未开始' };
    }

    if (this.winner) {
      return { success: false, message: '游戏已结束' };
    }

    // 验证是否轮到该玩家
    if (player.color !== this.currentPlayer) {
      return { success: false, message: '未轮到您下棋' };
    }

    // 验证位置
    if (row < 0 || row >= 15 || col < 0 || col >= 15) {
      return { success: false, message: '位置无效' };
    }

    if (this.board[row][col] !== 0) {
      return { success: false, message: '该位置已有棋子' };
    }

    // 下棋
    this.board[row][col] = player.color;

    // 检查胜利
    const isWin = this.checkWin(row, col, player.color);
    if (isWin) {
      this.winner = player.color;
    }

    // 切换玩家
    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;

    return {
      success: true,
      board: this.board,
      currentPlayer: this.currentPlayer,
      winner: this.winner
    };
  }

  // 检查胜利（五子连珠）
  checkWin(row, col, color) {
    const directions = [
      [0, 1],   // 横向
      [1, 0],   // 纵向
      [1, 1],   // 斜向\
      [1, -1]   // 斜向/
    ];

    for (let [dx, dy] of directions) {
      let count = 1; // 当前棋子

      // 正向检查
      let r = row + dx;
      let c = col + dy;
      while (r >= 0 && r < 15 && c >= 0 && c < 15 && this.board[r][c] === color) {
        count++;
        r += dx;
        c += dy;
      }

      // 反向检查
      r = row - dx;
      c = col - dy;
      while (r >= 0 && r < 15 && c >= 0 && c < 15 && this.board[r][c] === color) {
        count++;
        r -= dx;
        c -= dy;
      }

      if (count >= 5) {
        return true;
      }
    }

    return false;
  }

  // 重置棋盘
  resetBoard() {
    this.board = Array(15).fill(null).map(() => Array(15).fill(0));
    this.currentPlayer = 1;
    this.winner = null;
    if (this.players.length === 2) {
      this.gameStarted = true;
    } else {
      this.gameStarted = false;
    }
  }

  // 获取房间状态
  getState() {
    return {
      roomId: this.roomId,
      players: this.players,
      board: this.board,
      currentPlayer: this.currentPlayer,
      gameStarted: this.gameStarted,
      winner: this.winner
    };
  }
}

// Socket.io 连接处理
io.on('connection', (socket) => {
  console.log('用户连接:', socket.id);

  // 创建房间
  socket.on('createRoom', (data) => {
    const roomId = generateRoomId();
    const room = new Room(roomId);
    rooms.set(roomId, room);

    const result = room.addPlayer(socket.id, data.playerName || '玩家1');

    if (result.success) {
      socket.join(roomId);
      socket.roomId = roomId;
      socket.emit('roomCreated', {
        roomId,
        player: result.player,
        roomState: room.getState()
      });
    }
  });

  // 加入房间
  socket.on('joinRoom', (data) => {
    const { roomId, playerName } = data;
    const room = rooms.get(roomId);

    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    const result = room.addPlayer(socket.id, playerName || '玩家2');

    if (result.success) {
      socket.join(roomId);
      socket.roomId = roomId;

      // 通知加入者
      socket.emit('roomJoined', {
        roomId,
        player: result.player,
        roomState: room.getState()
      });

      // 通知房间内所有人游戏开始
      io.to(roomId).emit('gameStart', room.getState());
    } else {
      socket.emit('error', { message: result.message });
    }
  });

  // 下棋
  socket.on('makeMove', (data) => {
    const { row, col } = data;
    const room = rooms.get(socket.roomId);

    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    const result = room.makeMove(socket.id, row, col);

    if (result.success) {
      // 广播棋盘状态给房间内所有人
      io.to(socket.roomId).emit('moveMade', {
        row,
        col,
        color: room.board[row][col],
        currentPlayer: result.currentPlayer,
        winner: result.winner,
        board: result.board
      });
    } else {
      socket.emit('error', { message: result.message });
    }
  });

  // 重新开始游戏
  socket.on('restartGame', () => {
    const room = rooms.get(socket.roomId);

    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    room.resetBoard();
    io.to(socket.roomId).emit('gameRestart', room.getState());
  });

  // 聊天消息
  socket.on('chatMessage', (data) => {
    const room = rooms.get(socket.roomId);
    if (room) {
      const player = room.players.find(p => p.id === socket.id);
      io.to(socket.roomId).emit('chatMessage', {
        playerName: player ? player.name : '未知玩家',
        message: data.message,
        timestamp: Date.now()
      });
    }
  });

  // 断开连接
  socket.on('disconnect', () => {
    console.log('用户断开:', socket.id);

    if (socket.roomId) {
      const room = rooms.get(socket.roomId);
      if (room) {
        room.removePlayer(socket.id);

        // 通知房间内其他玩家
        io.to(socket.roomId).emit('playerLeft', {
          roomState: room.getState()
        });

        // 如果房间为空，删除房间
        if (room.players.length === 0) {
          rooms.delete(socket.roomId);
        }
      }
    }
  });
});

// 生成房间ID
function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// 启动服务器
const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
