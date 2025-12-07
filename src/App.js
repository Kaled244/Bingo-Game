import React, { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

function App() {
  const [gameCode, setGameCode] = useState('');
  const [cards, setCards] = useState([]);
  const [calledNumbers, setCalledNumbers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [autoCheck, setAutoCheck] = useState(false);
  const [gameStatus, setGameStatus] = useState('Enter game code');

  // Use your proxy server
  const PROXY_URL = '/api';

  // Use refs to prevent infinite loops
  const gameCodeRef = useRef(gameCode);
  const cardsRef = useRef(cards);
  const checkAllCardsForWinsRef = useRef(() => {});

  // Update refs when state changes
  useEffect(() => {
    gameCodeRef.current = gameCode;
  }, [gameCode]);

  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  // Get card function
  const getCard = useCallback(async () => {
    if (!gameCodeRef.current) {
      setGameStatus('Please enter a game code first');
      return;
    }

    try {
      setLoading(true);
      setGameStatus('Getting new card...');
      
      // Generate demo card data
      const generateColumn = (min, max) => {
        const numbers = new Set();
        while (numbers.size < 5) {
          numbers.add(Math.floor(Math.random() * (max - min + 1)) + min);
        }
        return Array.from(numbers).sort((a, b) => a - b);
      };

      const cardData = {
        B: generateColumn(1, 15),
        I: generateColumn(16, 30),
        N: generateColumn(31, 45),
        G: generateColumn(46, 60),
        O: generateColumn(61, 75)
      };
      
      const newCard = {
        token: `card_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        card: cardData,
        player_name: `Player ${cardsRef.current.length + 1}`,
        id: Date.now(),
        isWinning: false
      };
      
      setCards(prev => [...prev, newCard]);
      setGameStatus(`Card added for Player ${cardsRef.current.length + 1}`);
      
    } catch (error) {
      console.error('Error getting card:', error);
      setGameStatus(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }, []); // No dependencies - uses refs

  // Check BINGO locally
  const checkBingoLocally = useCallback((cardObj) => {
    if (!cardObj || calledNumbers.length < 5) return false;
    
    const matrix = [];
    for (let i = 0; i < 5; i++) {
      matrix[i] = [
        cardObj.B ? cardObj.B[i] : null,
        cardObj.I ? cardObj.I[i] : null,
        cardObj.N ? cardObj.N[i] : null,
        cardObj.G ? cardObj.G[i] : null,
        cardObj.O ? cardObj.O[i] : null
      ];
    }
    
    // Check rows
    for (let row = 0; row < 5; row++) {
      let rowComplete = true;
      for (let col = 0; col < 5; col++) {
        const cell = matrix[row][col];
        if (col === 2 && row === 2) continue;
        if (!calledNumbers.includes(cell)) {
          rowComplete = false;
          break;
        }
      }
      if (rowComplete) return true;
    }
    
    // Check columns
    for (let col = 0; col < 5; col++) {
      let colComplete = true;
      for (let row = 0; row < 5; row++) {
        const cell = matrix[row][col];
        if (col === 2 && row === 2) continue;
        if (!calledNumbers.includes(cell)) {
          colComplete = false;
          break;
        }
      }
      if (colComplete) return true;
    }
    
    // Check diagonals
    let diag1Complete = true;
    let diag2Complete = true;
    for (let i = 0; i < 5; i++) {
      if (i !== 2) {
        const cell1 = matrix[i][i];
        const cell2 = matrix[i][4 - i];
        if (!calledNumbers.includes(cell1)) diag1Complete = false;
        if (!calledNumbers.includes(cell2)) diag2Complete = false;
      }
    }
    
    return diag1Complete || diag2Complete;
  }, [calledNumbers]);

  // Check if a card is winning
  const checkCardWin = useCallback(async (card) => {
    try {
      const hasBingo = checkBingoLocally(card.card);
      if (hasBingo) {
        setCards(prev => prev.map(c => 
          c.id === card.id ? { ...c, isWinning: true } : c
        ));
        setGameStatus(`🎉 ${card.player_name} WON! 🎉`);
      }
      return hasBingo;
    } catch (error) {
      console.error('Error checking win:', error);
      return false;
    }
  }, [checkBingoLocally]);

  // Check all cards for wins
  const checkAllCardsForWins = useCallback(async () => {
    if (cardsRef.current.length === 0) return;
    
    setLoading(true);
    let anyWin = false;
    
    for (const card of cardsRef.current) {
      const won = await checkCardWin(card);
      if (won) anyWin = true;
    }
    
    if (!anyWin) {
      setGameStatus('No wins yet. Keep playing!');
    }
    
    setLoading(false);
  }, [checkCardWin]);

  // Store checkAllCardsForWins in ref
  useEffect(() => {
    checkAllCardsForWinsRef.current = checkAllCardsForWins;
  }, [checkAllCardsForWins]);

  // Fetch game board via proxy - SIMPLIFIED to avoid infinite loops
  const fetchGameBoard = useCallback(async (code) => {
    if (!code) return;
    
    try {
      setLoading(true);
      setGameStatus('Fetching game board...');
      
      const response = await fetch(`${PROXY_URL}/bingodashboard.php?bcode=${code}&dr=1`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.status}`);
      }
      
      const html = await response.text();
      
      if (html.length < 100) {
        throw new Error('Invalid response from server');
      }
      
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      
      // Find called numbers (green buttons)
      const calledButtons = doc.querySelectorAll('.btn-success');
      const calledNumbersArray = [];
      
      calledButtons.forEach(button => {
        const text = button.textContent.trim();
        const match = text.match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num >= 1 && num <= 75) {
            calledNumbersArray.push(num);
          }
        }
      });
      
      const uniqueNumbers = [...new Set(calledNumbersArray)].sort((a, b) => a - b);
      setCalledNumbers(uniqueNumbers);
      
      if (uniqueNumbers.length > 0) {
        setGameStatus(`${uniqueNumbers.length} numbers called`);
        // Check for wins
        checkAllCardsForWinsRef.current();
      } else {
        setGameStatus('Connected - No numbers called yet');
      }
      
    } catch (error) {
      console.error('Error in fetchGameBoard:', error);
      setGameStatus(`Error: ${error.message}`);
      setCalledNumbers([]);
    } finally {
      setLoading(false);
    }
  }, [PROXY_URL]); // Only depends on PROXY_URL

  // Manual refresh function
  const refreshGameBoard = useCallback(() => {
    if (gameCodeRef.current) {
      fetchGameBoard(gameCodeRef.current);
    }
  }, [fetchGameBoard]);

  // Initialize when game code changes
  useEffect(() => {
    if (gameCode) {
      fetchGameBoard(gameCode);
    }
  }, [gameCode]); // Only depends on gameCode

  // Auto-check for new numbers - FIXED: No dependency on fetchGameBoard
  useEffect(() => {
    let interval;
    if (autoCheck && gameCode) {
      interval = setInterval(() => {
        fetchGameBoard(gameCode);
      }, 10000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoCheck, gameCode, fetchGameBoard]);

  // Render BINGO card
  const renderCard = (card) => {
    const { card: cardObj, player_name, isWinning, id } = card;
    
    const allNumbers = [
      ...(cardObj.B || []),
      ...(cardObj.I || []),
      ...(cardObj.N || []),
      ...(cardObj.G || []),
      ...(cardObj.O || [])
    ];
    const markedCount = allNumbers.filter(num => calledNumbers.includes(num)).length;
    
    return (
      <div key={id} className={`bingo-card ${isWinning ? 'winning' : ''}`}>
        <div className="card-header">
          <h3>{player_name}</h3>
          {isWinning && <span className="win-badge">BINGO!</span>}
          <div className="marked-count">Marked: {markedCount}/24</div>
        </div>
        
        <div className="bingo-grid">
          {[
            { letter: 'B', numbers: cardObj.B || [] },
            { letter: 'I', numbers: cardObj.I || [] },
            { letter: 'N', numbers: cardObj.N || [] },
            { letter: 'G', numbers: cardObj.G || [] },
            { letter: 'O', numbers: cardObj.O || [] }
          ].map((col, colIndex) => (
            <div key={col.letter} className="bingo-column">
              <div className="bingo-letter">{col.letter}</div>
              {col.numbers.map((number, rowIndex) => {
                const isMarked = calledNumbers.includes(number);
                const isFree = colIndex === 2 && rowIndex === 2;
                
                return (
                  <div 
                    key={`${col.letter}-${rowIndex}`}
                    className={`bingo-cell ${isFree ? 'free' : ''} ${isMarked ? 'marked' : ''}`}
                  >
                    {isFree ? 'FREE' : number}
                    {isMarked && <div className="marker"></div>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        
        <div className="card-footer">
          <button 
            className="check-win-btn"
            onClick={() => checkCardWin(card)}
            disabled={loading}
          >
            Check Win
          </button>
        </div>
      </div>
    );
  };

  // Reset game
  const resetGame = () => {
    setCalledNumbers([]);
    setCards([]);
    setGameStatus('Game reset. Enter game code.');
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>🎯 BINGO Game</h1>
        <div className="game-info">
          <div className="game-code-display">
            Game Code: <strong>{gameCode || 'Enter code'}</strong>
          </div>
          <div className="game-status">
            Status: <span className={gameStatus.includes('WON') ? 'winning-status' : ''}>
              {gameStatus}
            </span>
          </div>
        </div>
      </header>

      <main className="App-main">
        <div className="control-panel">
          <div className="input-group">
            <label>Enter Game Code</label>
            <input
              type="text"
              value={gameCode}
              onChange={(e) => setGameCode(e.target.value)}
              placeholder="e.g., ykoKJCOR"
            />
          </div>

          <div className="button-group">
            <button 
              className="btn-primary"
              onClick={refreshGameBoard}
              disabled={loading || !gameCode}
            >
              {loading ? 'Loading...' : 'Roll Number'}
            </button>
            
            <button 
              className="btn-success"
              onClick={getCard}
              disabled={loading || !gameCode}
            >
              Get New Card
            </button>
            
            <button 
              className="btn-warning"
              onClick={checkAllCardsForWins}
              disabled={loading || cards.length === 0}
            >
              Check All Cards
            </button>
            
            <button 
              className="btn-danger"
              onClick={resetGame}
            >
              Reset Game
            </button>
          </div>

          <div className="auto-check-control">
            <label>
              <input
                type="checkbox"
                checked={autoCheck}
                onChange={(e) => setAutoCheck(e.target.checked)}
                disabled={loading}
              />
              Auto-roll every 10 seconds
            </label>
          </div>

          <div className="current-numbers-panel">
            <h3>Called Numbers ({calledNumbers.length})</h3>
            {calledNumbers.length === 0 ? (
              <p className="no-numbers">No numbers called yet</p>
            ) : (
              <div className="numbers-grid">
                {calledNumbers.map((num, index) => {
                  let letter = '';
                  if (num >= 1 && num <= 15) letter = 'B';
                  else if (num >= 16 && num <= 30) letter = 'I';
                  else if (num >= 31 && num <= 45) letter = 'N';
                  else if (num >= 46 && num <= 60) letter = 'G';
                  else if (num >= 61 && num <= 75) letter = 'O';
                  
                  return (
                    <span key={index} className="called-number">
                      {letter}{num}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="cards-panel">
          <div className="cards-header">
            <h2>Your BINGO Cards ({cards.length})</h2>
            <button 
              className="btn-clear"
              onClick={() => {
                setCards([]);
                setGameStatus('All cards cleared');
              }}
              disabled={cards.length === 0}
            >
              Clear Cards
            </button>
          </div>

          {cards.length === 0 ? (
            <div className="no-cards-message">
              <p>No cards yet. Enter game code and click "Get New Card"!</p>
            </div>
          ) : (
            <div className="cards-container">
              {cards.map(renderCard)}
            </div>
          )}
        </div>
      </main>

      {loading && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <p>Loading...</p>
        </div>
      )}
    </div>
  );
}

export default App;