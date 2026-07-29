import React, { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import {
  generateFlavor,
  FLAVOR_BUILDING_TYPES,
  TAVERN_NAMES,
  INN_NAMES,
  CATHEDRAL_NAMES,
  MARKET_NAMES,
  GUILDHALL_NAMES,
  CASTLE_NAMES,
  SPECIAL_NAMES,
  SLUM_NAMES,
} from './flavor';

const SIZE_OPTIONS = [
  { value: 'small', label: '村（30×30）' },
  { value: 'medium', label: '町（60×60）' },
  { value: 'large', label: '都市（100×100）' },
];

const TERRAIN_OPTIONS = [
  { value: 'plains', label: '平原' },
  { value: 'hills', label: '丘陵' },
  { value: 'mountains', label: '山岳' },
  { value: 'coast', label: '海岸・港湾' },
  { value: 'forest', label: '森林' },
  { value: 'river', label: '河川・中州' },
  { value: 'swamp', label: '湿地' },
  { value: 'cliff', label: '崖・峡谷' },
];

const SECURITY_OPTIONS = [
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
];

const DEFAULT_CONFIG = {
  cityName: '',
  seed: 'dnd-town-8842',
  size: 'medium',
  terrain: 'plains',
  security: 'medium',
  density: 0.3,
  hasGrid: true,
  majorCounts: {
    castle: 1,
    manor: 0,
    tavern: 2,
    inn: 2,
    cathedral: 1,
    marketplace: 1,
    guildhall: 1,
  },
  specials: {
    farmland: true,
    pasture: true,
    graveyard: true,
    square: true,
    well: true,
    training: true,
  },
};

const BUILDING_COLORS = {
  CASTLE: '#8B5A2B',
  MANOR: '#9B6E53',
  TAVERN: '#A0522D',
  INN: '#D97706',
  TEMPLE: '#4169E1',
  CATHEDRAL: '#2563EB',
  MARKETPLACE: '#B8860B',
  GUILDHALL: '#6B7280',
  HOUSE: '#c0c0c0',
  FARMLAND: '#3B7A3B',
  PASTURE: '#4C7A2F',
  GRAVEYARD: '#6E7B8B',
  TOWN_SQUARE: '#D2B48C',
  TOWN_WELL: '#60A5FA',
  TRAINING: '#708090',
  SLUM: '#7D5A5A',
};

const BUILDING_LABELS = {
  CASTLE: '城',
  MANOR: '領主の館',
  TAVERN: '酒場',
  INN: '宿屋',
  TEMPLE: '神殿',
  CATHEDRAL: '寺院',
  MARKETPLACE: '市場',
  GUILDHALL: 'ギルド',
  HOUSE: '民家',
  FARMLAND: '農地',
  PASTURE: '牧草地',
  GRAVEYARD: '墓地',
  SQUARE: '中央広場',
  WELL: '井戸',
  TOWN_SQUARE: '中央広場',
  TOWN_WELL: '井戸',
  TRAINING: '訓練場',
  SLUM: '貧民街',
};

function createSeededRng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function () {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
  };
}

function generateRandomSeed() {
  return `seed-${Math.random().toString(36).slice(2, 10)}`;
}

function randomChoice(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function createDeterministicId(rng) {
  return `bldg_${Math.floor(rng() * 0x1000000).toString(36)}_${Math.floor(rng() * 0x10000).toString(36)}`;
}

function getGridSize(sizeKey) {
  if (sizeKey === 'small') return 30;
  if (sizeKey === 'large') return 100;
  return 60;
}

function generateCityName(seed, rng) {
  const adjectives = ['銀', '霧', '風', '星', '月', '赤', '青', '古'];
  const nouns = ['の街', 'の集落', 'の港', 'の砦', 'の郷', 'の谷'];
  if (seed && seed.trim().length > 0) {
    return `${seed.trim()}の街`;
  }
  return `${randomChoice(rng, adjectives)}${randomChoice(rng, nouns)}`;
}

function createEmptyGrid(size, terrain, rng) {
  const grid = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      terrain: 'ground',
      elevation: 1,
      zone: 'CORE_ZONE',
      isRoad: false,
      isBridge: false,
      isOccupied: false,
      buildingType: 'EMPTY',
      buildingId: null,
      featureType: 'EMPTY',
      featureId: null,
      isOrigin: false,
    }))
  );

  const centerX = (size - 1) / 2;
  const centerY = (size - 1) / 2;
  const maxRadius = Math.hypot(centerX, centerY);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dist = Math.hypot(x - centerX, y - centerY);
      const ratio = dist / maxRadius;
      if (ratio < 0.35) {
        grid[y][x].zone = 'CORE_ZONE';
      } else if (ratio < 0.65) {
        grid[y][x].zone = 'MID_ZONE';
      } else {
        grid[y][x].zone = 'OUTSKIRTS_ZONE';
      }
    }
  }

  if (terrain === 'coast') {
    const shore = Math.max(3, Math.floor(size * (0.14 + rng() * 0.08)));
    const amplitude = Math.max(1, Math.floor(size * (0.04 + rng() * 0.03)));
    const phase = rng() * Math.PI * 2;
    const thickness = Math.max(1, Math.floor(size * (0.02 + rng() * 0.02)));
    for (let y = 0; y < shore; y += 1) {
      const wobble = Math.floor((Math.sin((y / shore) * Math.PI + phase) + 1) * amplitude);
      const curve = Math.min(size - 1, Math.max(0, Math.floor(size * 0.08) + wobble + Math.floor(rng() * 3) - 1));
      for (let x = size - curve - 1 - thickness; x < size; x += 1) {
        if (x >= 0) {
          grid[y][x].terrain = 'water';
          grid[y][x].elevation = 0;
        }
      }
    }
  }

  if (terrain === 'river') {
    const x0 = Math.floor(size / 2) + (rng() < 0.5 ? -1 : 1);
    for (let y = 0; y < size; y += 1) {
      const offset = Math.floor(Math.sin((y / size) * Math.PI * 2) * 1.5);
      const rx = Math.min(size - 1, Math.max(0, x0 + offset));
      grid[y][rx].terrain = 'water';
      grid[y][rx].elevation = 0;
      if (rx > 0) {
        grid[y][rx - 1].terrain = 'water';
        grid[y][rx - 1].elevation = 0;
      }
      if (rx < size - 1) {
        grid[y][rx + 1].terrain = 'water';
        grid[y][rx + 1].elevation = 0;
      }
    }
  }

  if (terrain === 'swamp') {
    for (let i = 0; i < size * 4; i += 1) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      grid[y][x].terrain = 'water';
      grid[y][x].elevation = 0;
      if (rng() < 0.4) {
        const nx = Math.min(size - 1, Math.max(0, x + (rng() < 0.5 ? -1 : 1)));
        const ny = Math.min(size - 1, Math.max(0, y + (rng() < 0.5 ? -1 : 1)));
        grid[ny][nx].terrain = 'water';
        grid[ny][nx].elevation = 0;
      }
    }
  }

  if (terrain === 'forest') {
    const initialTrees = Math.floor(size * 8);
    for (let i = 0; i < initialTrees; i += 1) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      if (grid[y][x].terrain === 'ground') {
        grid[y][x].terrain = 'forest';
      }
    }

    // 追加の拡散で森を濃くする
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        if (grid[y][x].terrain === 'ground') {
          const neighborForest = [
            grid[y - 1][x],
            grid[y + 1][x],
            grid[y][x - 1],
            grid[y][x + 1],
          ].filter((cell) => cell.terrain === 'forest').length;
          if (neighborForest >= 2 && rng() < 0.45) {
            grid[y][x].terrain = 'forest';
          }
        }
      }
    }
  }

  if (terrain === 'hills' || terrain === 'mountains' || terrain === 'cliff') {
    const centerX = Math.floor(size / 2);
    const centerY = Math.floor(size / 2);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dist = Math.hypot(x - centerX, y - centerY) / Math.hypot(centerX, centerY);
        if (terrain === 'mountains') {
          if (dist < 0.55) {
            grid[y][x].elevation = 2;
            if (rng() < 0.35) {
              grid[y][x].terrain = 'cliff';
            }
          } else if (dist < 0.75) {
            grid[y][x].elevation = 1;
          }
        } else if (terrain === 'hills') {
          if (dist < 0.65 && rng() < 0.6) {
            grid[y][x].elevation = 2;
            grid[y][x].terrain = 'hill';
          }
        } else if (terrain === 'cliff') {
          if (dist > 0.65 && rng() < 0.5) {
            grid[y][x].terrain = 'cliff';
            grid[y][x].elevation = 2;
          }
        }
      }
    }
  }

  return grid;
}

function placeRiverBridge(grid, rng) {
  const waterYs = [...new Set(grid.flat().filter((cell) => cell.terrain === 'water').map((cell) => cell.y))];
  if (waterYs.length === 0) return;
  const centerY = Math.floor(grid.length / 2);
  waterYs.sort((a, b) => Math.abs(a - centerY) - Math.abs(b - centerY));
  const bridgeY = waterYs[0];
  for (let x = 0; x < grid.length; x += 1) {
    const cell = grid[bridgeY][x];
    if (cell?.terrain === 'water') {
      cell.isBridge = true;
    }
  }
}

function markCellRoad(grid, x, y) {
  const cell = grid[y] && grid[y][x];
  if (!cell) return;
  if (cell.isOccupied && !cell.isRoad) return; // 建物がある場所は上書きしない
  if (cell.terrain === 'cliff') return;
  if (cell.terrain === 'water' && !cell.isBridge) return;
  cell.isRoad = true;
  cell.isOccupied = true;
  cell.buildingType = 'ROAD';
  cell.featureType = 'ROAD';
  cell.featureId = null;
}

function markRoadArea(grid, x, y, width) {
  const half = Math.floor(width / 2);
  for (let dy = -half; dy <= half; dy += 1) {
    for (let dx = -half; dx <= half; dx += 1) {
      markCellRoad(grid, x + dx, y + dy);
    }
  }
}

function findPath(grid, start, end) {
  const size = grid.length;
  const open = [{ ...start, cost: 0, score: 0, cameFrom: null }];
  const closed = new Set();
  const key = (p) => `${p.x},${p.y}`;

  while (open.length) {
    open.sort((a, b) => a.score - b.score);
    const current = open.shift();
    if (current.x === end.x && current.y === end.y) {
      const path = [];
      let node = current;
      while (node) {
        path.unshift({ x: node.x, y: node.y });
        node = node.cameFrom;
      }
      return path;
    }
    closed.add(key(current));

    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const neighbor = grid[ny][nx];
      if (!neighbor || neighbor.terrain === 'cliff' || (neighbor.terrain === 'water' && !neighbor.isBridge)) continue;
      const neighborKey = `${nx},${ny}`;
      if (closed.has(neighborKey)) continue;
      const cost = current.cost + 1 + (neighbor.isRoad ? 0 : 0.2);
      const score = cost + Math.hypot(end.x - nx, end.y - ny);
      const existing = open.find((item) => item.x === nx && item.y === ny);
      if (!existing || cost < existing.cost) {
        open.push({ x: nx, y: ny, cost, score, cameFrom: current });
      }
    }
  }
  return null;
}

function generateMainRoads(grid, rng) {
  const size = grid.length;
  const hub = { x: Math.floor(size / 2), y: Math.floor(size / 2) };
  const mainWidth = 2 + (rng() < 0.5 ? 0 : 1);
  markRoadArea(grid, hub.x, hub.y, mainWidth);

  const edges = [
    { x: 0, y: hub.y },
    { x: size - 1, y: hub.y },
    { x: hub.x, y: 0 },
    { x: hub.x, y: size - 1 },
  ];

  // 1. 幹線道路の生成 (A* Pathfinding)
  for (const target of edges) {
    const path = findPath(grid, hub, target);
    if (path) {
      for (const point of path) {
        markRoadArea(grid, point.x, point.y, mainWidth);
      }
    }
  }
}

function generateAlleys(grid, security, rng) {
  const size = grid.length;
    // 2. 裏路地の生成
  if (security === 'high') {
    // 【高治安】格子状ロジック：一定間隔で直角に長く伸ばす
    const stepInterval = 4; // 4マス間隔で路地候補を作る
    const alleyWidth = 1;

    for (let y = 2; y < size - 2; y += stepInterval) {
      for (let x = 2; x < size - 2; x += stepInterval) {
        // すでに道路である場所をスタート起点にする
        if (!grid[y][x].isRoad) continue;
        if (rng() > 0.6) continue; // 60%の確率で伸長

        // 4方向へ直進させる
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of dirs) {
          if (rng() > 0.5) continue; // 各方向50%
          
          let cx = x;
          let cy = y;
          const maxDistance = 15 + Math.floor(rng() * 10); // 15〜25マスしっかり伸ばす

          for (let step = 0; step < maxDistance; step++) {
            cx += dx;
            cy += dy;

            if (cx < 1 || cy < 1 || cx >= size - 1 || cy >= size - 1) break;
            const targetCell = grid[cy][cx];
            if (targetCell.terrain === 'water' || targetCell.terrain === 'cliff') break;

            markRoadArea(grid, cx, cy, alleyWidth);
          }
        }
      }
    }
  } else {
    // 【中・低治安】ランダムウォーク：直進性を維持しつつ有機的に分岐させる
    const alleyWidth = 1;
    const numBranches = security === 'low' ? Math.floor(size * 0.8) : Math.floor(size * 0.5); // 治安が低いほど本数を増やす
    const maxWalkSteps = security === 'low' ? 25 : 18;

    for (let i = 0; i < numBranches; i++) {
      // 既存の道路セルからスタート地点をランダム選択
      const currentRoadCells = grid.flat().filter((cell) => cell.isRoad);
      if (currentRoadCells.length === 0) break;

      const start = randomChoice(rng, currentRoadCells);
      let cx = start.x;
      let cy = start.y;

      // 初期進行方向（上下左右）
      let [dx, dy] = randomChoice(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]]);

      for (let step = 0; step < maxWalkSteps; step++) {
        // 20%の確率で方向転換（曲がりくねらせる）
        if (rng() < 0.2) {
          const possibleDirs = dx !== 0 
            ? [[0, 1], [0, -1]]  // 横移動中なら縦へ
            : [[1, 0], [-1, 0]]; // 縦移動中なら横へ
          [dx, dy] = randomChoice(rng, possibleDirs);
        }

        const nx = cx + dx;
        const ny = cy + dy;

        // マップ端・障害物判定
        if (nx < 1 || ny < 1 || nx >= size - 1 || ny >= size - 1) break;
        const nextCell = grid[ny][nx];
        if (nextCell.terrain === 'water' || nextCell.terrain === 'cliff') break;

        cx = nx;
        cy = ny;
        markRoadArea(grid, cx, cy, alleyWidth);
      }
    }
  }
}

function areaClear(grid, x, y, width, height) {
  const size = grid.length;
  if (x < 1 || y < 1 || x + width > size - 1 || y + height > size - 1) return false;
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      const cell = grid[y + dy][x + dx];
      if (!cell || cell.terrain === 'water' || cell.terrain === 'cliff' || cell.isRoad || cell.isOccupied) return false;
    }
  }
  return true;
}

function countAdjacentRoads(grid, x, y, width, height) {
  let count = 0;
  for (let dy = -1; dy <= height; dy += 1) {
    for (let dx = -1; dx <= width; dx += 1) {
      if (dx !== -1 && dx !== width && dy !== -1 && dy !== height) continue;
      const cell = grid[y + dy]?.[x + dx];
      if (cell?.isRoad) count += 1;
    }
  }
  return count;
}

function countRoadIntersections(grid, x, y, width, height) {
  let count = 0;
  for (let dy = -1; dy <= height; dy += 1) {
    for (let dx = -1; dx <= width; dx += 1) {
      if (dx !== -1 && dx !== width && dy !== -1 && dy !== height) continue;
      const cell = grid[y + dy]?.[x + dx];
      if (!cell?.isRoad) continue;
      const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((sum, [mx, my]) => {
        const adjacent = grid[y + dy + my]?.[x + dx + mx];
        return sum + (adjacent?.isRoad ? 1 : 0);
      }, 0);
      if (neighbors >= 3) count += 1;
    }
  }
  return count;
}

function countElevated(grid, x, y, width, height) {
  let count = 0;
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      if (grid[y + dy][x + dx].elevation >= 2) count += 1;
    }
  }
  return count;
}

function countTerrain(grid, x, y, width, height, terrainType) {
  let count = 0;
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      if (grid[y + dy][x + dx].terrain === terrainType) count += 1;
    }
  }
  return count;
}

function countZone(grid, x, y, width, height, zoneType) {
  let count = 0;
  for (let dy = 0; dy < height; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      if (grid[y + dy][x + dx].zone === zoneType) count += 1;
    }
  }
  return count;
}

function isAdjacentToBuilding(x, y, width, height, building) {
  const adjacentHoriz = (x + width === building.x || building.x + building.width === x) && !(y + height <= building.y || y >= building.y + building.height);
  const adjacentVert = (y + height === building.y || building.y + building.height === y) && !(x + width <= building.x || x >= building.x + building.width);
  return adjacentHoriz || adjacentVert;
}

function placeBuilding(grid, building, rng, prefer) {
  const size = grid.length;
  const candidates = [];
  for (let y = 1; y < size - building.height; y += 1) {
    for (let x = 1; x < size - building.width; x += 1) {
      if (!areaClear(grid, x, y, building.width, building.height)) continue;
      const roadAdj = countAdjacentRoads(grid, x, y, building.width, building.height);
      const elevated = countElevated(grid, x, y, building.width, building.height);
      const intersection = countRoadIntersections(grid, x, y, building.width, building.height);
      let score = roadAdj * 2 + rng();
      if (prefer === 'water') score += countTerrain(grid, x, y, building.width, building.height, 'water') * 5;
      if (prefer === 'hill') score += elevated * 18;
      if (prefer === 'intersection') score += intersection * 12;
      if (building.type === 'CASTLE' || building.type === 'MANOR') {
        score += countZone(grid, x, y, building.width, building.height, 'CORE_ZONE') * 6;
        score += elevated * 6;
      }
      if (building.type === 'TAVERN' || building.type === 'INN') {
        score += countZone(grid, x, y, building.width, building.height, 'CORE_ZONE') * 3;
        score += countZone(grid, x, y, building.width, building.height, 'MID_ZONE') * 2;
        score -= countZone(grid, x, y, building.width, building.height, 'OUTSKIRTS_ZONE') * 3;
      }
      if (building.type === 'MARKETPLACE' || building.type === 'GUILDHALL' || building.type === 'CATHEDRAL') {
        score += countZone(grid, x, y, building.width, building.height, 'CORE_ZONE') * 4;
      }
      candidates.push({ x, y, score });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const choice = candidates[0];
  const id = createDeterministicId(rng);
  const placed = { ...building, id, x: choice.x, y: choice.y, isOrigin: true };
  for (let dy = 0; dy < placed.height; dy += 1) {
    for (let dx = 0; dx < placed.width; dx += 1) {
      const cell = grid[choice.y + dy][choice.x + dx];
      cell.buildingId = id;
      cell.featureId = id;
      cell.isOccupied = true;
      cell.buildingType = placed.type;
      cell.featureType = placed.type;
      cell.isOrigin = dy === 0 && dx === 0;
    }
  }
  return placed;
}

function findSpecialPlacementCandidate(grid, type, dims, rng, majorBuildings) {
  const size = grid.length;
  const temple = majorBuildings.find((b) => b.type === 'TEMPLE');
  const castle = majorBuildings.find((b) => b.type === 'CASTLE');
  const candidates = [];
  const maxAttempts = 50;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const x = 1 + Math.floor(rng() * (size - dims.width - 1));
    const y = 1 + Math.floor(rng() * (size - dims.height - 1));
    if (!areaClear(grid, x, y, dims.width, dims.height)) continue;
    const distCenter = Math.hypot(x + dims.width / 2 - size / 2, y + dims.height / 2 - size / 2);
    const edgeDistance = Math.min(x, y, size - dims.width - x, size - dims.height - y);
    const groundScore = countTerrain(grid, x, y, dims.width, dims.height, 'ground');
    const roadAdj = countAdjacentRoads(grid, x, y, dims.width, dims.height);
    const outskirtsCoverage = countZone(grid, x, y, dims.width, dims.height, 'OUTSKIRTS_ZONE');
    const coreCoverage = countZone(grid, x, y, dims.width, dims.height, 'CORE_ZONE');
    let score = -Infinity;
    if (type === 'farmland') {
      if (outskirtsCoverage < dims.width * dims.height * 0.9) continue;
      score = edgeDistance * 2 + groundScore * 4 - roadAdj * 2 + outskirtsCoverage * 1.5;
    } else if (type === 'pasture') {
      if (outskirtsCoverage < dims.width * dims.height * 0.85) continue;
      score = edgeDistance * 2 + groundScore * 3 - roadAdj * 2 + outskirtsCoverage * 1.2;
    } else if (type === 'graveyard') {
      if (outskirtsCoverage < dims.width * dims.height * 0.4 && !temple) continue;
      score = edgeDistance * 1.5 + roadAdj * 2 - distCenter * 0.1 + outskirtsCoverage * 1.2;
      if (temple && isAdjacentToBuilding(x, y, dims.width, dims.height, temple)) score += 140;
    } else if (type === 'square') {
      score = -distCenter * 2 + roadAdj * 4 + coreCoverage * 2;
    } else if (type === 'well') {
      score = roadAdj * 6 - distCenter * 0.5 + coreCoverage * 1.5;
    } else if (type === 'training') {
      score = roadAdj * 2 - distCenter * 0.5 + coreCoverage * 1.2;
      if (castle && isAdjacentToBuilding(x, y, dims.width, dims.height, castle)) score += 140;
    }
    candidates.push({ x, y, score });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

function expandOutskirtsCluster(grid, placed, rng) {
  const expansions = Math.floor(rng() * 3) + 2;
  const directions = ['left', 'right', 'up', 'down'];
  for (let i = 0; i < expansions; i += 1) {
    if (rng() > 0.6) break;
    const extension = randomChoice(rng, [6, 8, 10]);
    const direction = randomChoice(rng, directions);
    let newX = placed.x;
    let newY = placed.y;
    let newWidth = placed.width;
    let newHeight = placed.height;
    if (direction === 'left') {
      newX = placed.x - extension;
      newWidth = placed.width + extension;
    } else if (direction === 'right') {
      newWidth = placed.width + extension;
    } else if (direction === 'up') {
      newY = placed.y - extension;
      newHeight = placed.height + extension;
    } else if (direction === 'down') {
      newHeight = placed.height + extension;
    }
    if (newX < 1 || newY < 1 || newX + newWidth >= grid.length - 1 || newY + newHeight >= grid.length - 1) continue;
    if (!areaClear(grid, newX, newY, newWidth, newHeight)) continue;
    const outskirtsCoverage = countZone(grid, newX, newY, newWidth, newHeight, 'OUTSKIRTS_ZONE');
    if (outskirtsCoverage < newWidth * newHeight * 0.8) continue;
    for (let dy = 0; dy < newHeight; dy += 1) {
      for (let dx = 0; dx < newWidth; dx += 1) {
        const cell = grid[newY + dy][newX + dx];
        cell.buildingId = placed.id;
        cell.featureId = placed.id;
        cell.isOccupied = true;
        cell.buildingType = placed.type;
        cell.featureType = placed.type;
        cell.isOrigin = dy === 0 && dx === 0 && newX === placed.x && newY === placed.y;
      }
    }
    placed.x = newX;
    placed.y = newY;
    placed.width = newWidth;
    placed.height = newHeight;
  }
}

function placeSpecialArea(grid, type, rng, majorBuildings) {
  const size = grid.length;
  const options = {
    farmland: [
      { width: 20, height: 20 },
      { width: 18, height: 18 },
      { width: 16, height: 16 },
      { width: 14, height: 14 },
      { width: 12, height: 12 },
      { width: 10, height: 10 },
      { width: 8, height: 8 },
    ],
    pasture: [
      { width: 20, height: 20 },
      { width: 18, height: 18 },
      { width: 16, height: 16 },
      { width: 14, height: 14 },
      { width: 12, height: 12 },
      { width: 10, height: 10 },
      { width: 8, height: 8 },
    ],
    graveyard: [
      { width: 7, height: 7 },
      { width: 8, height: 8 },
      { width: 9, height: 9 },
      { width: 10, height: 10 },
    ],
    square: [
      { width: 6, height: 6 },
      { width: 7, height: 7 },
      { width: 8, height: 8 },
      { width: 9, height: 9 },
      { width: 10, height: 10 },
    ],
    well: [
      { width: 1, height: 1 },
      { width: 2, height: 2 },
    ],
    training: [
      { width: 4, height: 4 },
      { width: 5, height: 5 },
      { width: 6, height: 6 },
    ],
  };
  const typeOptions = options[type] || [];
  if (typeOptions.length === 0) return null;
  let chosenDims = null;
  let choice = null;
  for (const dims of typeOptions) {
    const candidate = findSpecialPlacementCandidate(grid, type, dims, rng, majorBuildings);
    if (candidate) {
      chosenDims = dims;
      choice = candidate;
      break;
    }
  }
  if (!choice) return null;
  const id = createDeterministicId(rng);
  const featureType = type === 'square' ? 'TOWN_SQUARE' : type === 'well' ? 'TOWN_WELL' : type.toUpperCase();
  const placed = {
    id,
    name: randomChoice(rng, SPECIAL_NAMES[type]),
    type: featureType,
    width: chosenDims.width,
    height: chosenDims.height,
    x: choice.x,
    y: choice.y,
    npc: null,
    rumor: null,
    quality: null,
    isOrigin: true,
  };
  for (let dy = 0; dy < placed.height; dy += 1) {
    for (let dx = 0; dx < placed.width; dx += 1) {
      const cell = grid[placed.y + dy][placed.x + dx];
      cell.buildingId = id;
      cell.featureId = id;
      cell.isOccupied = true;
      cell.buildingType = placed.type;
      cell.featureType = placed.type;
      cell.isOrigin = dy === 0 && dx === 0;
    }
  }
  if (type === 'farmland' || type === 'pasture') {
    expandOutskirtsCluster(grid, placed, rng);
  }
  return placed;
}

function placeSlumArea(grid, rng, majorBuildings, specialBuildings) {
  const size = grid.length;
  const options = [
    { width: 8, height: 8 },
    { width: 9, height: 9 },
    { width: 10, height: 10 },
    { width: 11, height: 11 },
  ];
  const dims = randomChoice(rng, options);
  const candidates = [];
  for (let y = 1; y < size - dims.height; y += 1) {
    for (let x = 1; x < size - dims.width; x += 1) {
      if (!areaClear(grid, x, y, dims.width, dims.height)) continue;
      const roadAdj = countAdjacentRoads(grid, x, y, dims.width, dims.height);
      const nearMajor = majorBuildings.some((b) => Math.abs(b.x - x) < 8 && Math.abs(b.y - y) < 8);
      const nearSpecial = specialBuildings.some((b) => Math.abs(b.x - x) < 6 && Math.abs(b.y - y) < 6);
      const distCenter = Math.hypot(x + dims.width / 2 - size / 2, y + dims.height / 2 - size / 2);
      let score = distCenter * 1.2 - roadAdj * 0.6;
      if (!nearMajor) score += 20;
      if (nearSpecial) score += 12;
      candidates.push({ x, y, score });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return rng() - 0.5;
  });
  const choice = candidates[0];
  const id = createDeterministicId(rng);
  const placed = {
    id,
    name: randomChoice(rng, SLUM_NAMES),
    type: 'SLUM',
    width: dims.width,
    height: dims.height,
    x: choice.x,
    y: choice.y,
    npc: null,
    rumor: null,
    quality: '下層階級',
    isOrigin: true,
  };
  for (let dy = 0; dy < dims.height; dy += 1) {
    for (let dx = 0; dx < dims.width; dx += 1) {
      const cell = grid[choice.y + dy][choice.x + dx];
      cell.buildingId = id;
      cell.featureId = id;
      cell.isOccupied = true;
      cell.buildingType = placed.type;
      cell.featureType = placed.type;
      cell.isOrigin = dy === 0 && dx === 0;
    }
  }
  return placed;
}

function placeMajorBuildings(grid, config, rng) {
  const placements = [];
  const requested = [];
  const castleSizes = [12, 13, 14, 15];
  const manorSizes = [8, 9, 10];
  const tavernSizes = [4, 5, 6];
  const innSizes = [5, 6, 7, 8];
  const cathedralSizes = [8, 9, 10, 11, 12];
  const marketplaceSizes = [6, 7, 8];
  const guildhallSizes = [5, 6, 7];

  if (config.majorCounts.castle > 0) {
    const size = randomChoice(rng, castleSizes);
    requested.push({ type: 'CASTLE', width: size, height: size, name: randomChoice(rng, CASTLE_NAMES), prefer: 'hill' });
  }
  if (config.majorCounts.manor > 0) {
    const size = randomChoice(rng, manorSizes);
    requested.push({ type: 'MANOR', width: size, height: size, name: randomChoice(rng, CASTLE_NAMES), prefer: 'hill' });
  }
  for (let i = 0; i < config.majorCounts.tavern; i += 1) {
    const size = randomChoice(rng, tavernSizes);
    requested.push({ type: 'TAVERN', width: size, height: size, name: randomChoice(rng, TAVERN_NAMES), prefer: 'road' });
  }
  for (let i = 0; i < config.majorCounts.inn; i += 1) {
    const size = randomChoice(rng, innSizes);
    requested.push({ type: 'INN', width: size, height: size, name: randomChoice(rng, INN_NAMES), prefer: 'road' });
  }
  for (let i = 0; i < config.majorCounts.cathedral; i += 1) {
    const size = randomChoice(rng, cathedralSizes);
    requested.push({ type: 'CATHEDRAL', width: size, height: size, name: randomChoice(rng, CATHEDRAL_NAMES), prefer: 'intersection' });
  }
  for (let i = 0; i < config.majorCounts.marketplace; i += 1) {
    const size = randomChoice(rng, marketplaceSizes);
    requested.push({ type: 'MARKETPLACE', width: size, height: size, name: randomChoice(rng, MARKET_NAMES), prefer: 'intersection' });
  }
  for (let i = 0; i < config.majorCounts.guildhall; i += 1) {
    const size = randomChoice(rng, guildhallSizes);
    requested.push({ type: 'GUILDHALL', width: size, height: size, name: randomChoice(rng, GUILDHALL_NAMES), prefer: 'road' });
  }

  requested.sort((a, b) => b.width * b.height - a.width * a.height);
  for (const item of requested) {
    const building = placeBuilding(grid, item, rng, item.prefer);
    if (building) placements.push(building);
  }

  return placements;
}

function fillHousing(grid, config, rng, buildings) {
  const emptyCells = grid.flat().filter((cell) => !cell.isOccupied && cell.terrain === 'ground');
  const targetCount = Math.floor(emptyCells.length * config.density);
  let placedCount = 0;
  const housing = [];
  const enriched = emptyCells.map((cell) => ({
    ...cell,
    roadScore: countAdjacentRoads(grid, cell.x, cell.y, 1, 1),
  }));
  enriched.sort((a, b) =>
    config.security === 'low'
      ? a.roadScore - b.roadScore || rng() - 0.5
      : b.roadScore - a.roadScore || rng() - 0.5
  );

  for (const cell of enriched) {
    if (placedCount >= targetCount) break;
    const sizes = [3, 3, 4, 5];
    const sizeType = randomChoice(rng, sizes);
    const width = sizeType;
    const height = sizeType;
    if (!areaClear(grid, cell.x, cell.y, width, height)) continue;
    const id = createDeterministicId(rng);
    const house = {
      id,
      name: `民家区${placedCount + 1}`,
      type: 'HOUSE',
      x: cell.x,
      y: cell.y,
      width,
      height,
      npc: null,
      rumor: null,
      quality: '庶民向け',
      isOrigin: true,
    };
    for (let dy = 0; dy < height; dy += 1) {
      for (let dx = 0; dx < width; dx += 1) {
        const target = grid[cell.y + dy][cell.x + dx];
        target.buildingId = id;
        target.featureId = id;
        target.isOccupied = true;
        target.buildingType = 'HOUSE';
        target.featureType = 'HOUSE';
        target.isOrigin = dy === 0 && dx === 0;
      }
    }
    housing.push(house);
    placedCount += width * height;
  }

  return housing;
}

function createMapData(config) {
  const rng = createSeededRng(config.seed || 'default-seed');
  const size = getGridSize(config.size);
  const grid = createEmptyGrid(size, config.terrain, rng);
  if (config.terrain === 'river') {
    placeRiverBridge(grid, rng);
  }
  
  // 1. 主要道路の生成
  generateMainRoads(grid, rng);

  // 2. 主要な建物の配置
  const majorBuildings = placeMajorBuildings(grid, config, rng);
  
  // 3. 特殊エリアの配置
  const specialBuildings = [];
  Object.keys(config.specials).forEach((type) => {
    if (config.specials[type]) {
      const placed = placeSpecialArea(grid, type, rng, majorBuildings);
      if (placed) specialBuildings.push(placed);
    }
  });

  // 4. スラム街の配置（低治安時）
  const slumBuilding = config.security === 'low' ? placeSlumArea(grid, rng, majorBuildings, specialBuildings) : null;
  if (slumBuilding) specialBuildings.push(slumBuilding);

  // 5. 裏路地の生成
  generateAlleys(grid, config.security, rng);

  // 6. 住宅の配置
  const housing = fillHousing(grid, config, rng, majorBuildings.concat(specialBuildings));

  const allBuildings = [...majorBuildings, ...specialBuildings, ...housing];
  generateFlavor(allBuildings, rng);
  return { grid, buildings: allBuildings };
}

function buildExportGrid(grid) {
  return grid.map((row) =>
    row.map((cell) => ({
      terrain: cell.terrain,
      zone: cell.zone,
      isRoad: cell.isRoad,
      buildingId: cell.buildingId,
      featureType: cell.featureType,
      featureId: cell.featureId,
    }))
  );
}

function drawMapOnCanvas(canvas, mapData, config, width, height, options = {}) {
  const dpr = options.dpr ?? 1;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  if (options.setStyle) {
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#f5f2ea';
  ctx.fillRect(0, 0, width, height);

  const grid = mapData.grid;
  const size = grid.length;
  const padding = options.padding ?? Math.max(24, Math.floor(Math.min(width, height) * 0.08));
  const availableSize = Math.min(width, height) - padding * 2;
  const cellSize = Math.floor(availableSize / size);
  const mapSize = cellSize * size;
  const extra = Math.min(width, height) - padding * 2 - mapSize;
  const baseOffset = padding + Math.floor(extra / 2);
  const mapX = baseOffset;
  const mapY = baseOffset;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cell = grid[y][x];
      const px = mapX + x * cellSize;
      const py = mapY + y * cellSize;
      let fillStyle = '#f2e9d2';
      if (cell.terrain === 'water') fillStyle = '#4da6ff';
      if (cell.terrain === 'forest') fillStyle = '#6a994e';
      if (cell.terrain === 'hill') fillStyle = '#c2b280';
      if (cell.terrain === 'cliff') fillStyle = '#5f5750';
      if (cell.isBridge) fillStyle = '#a67c52';
      ctx.fillStyle = fillStyle;
      ctx.fillRect(px, py, cellSize, cellSize);
      if (cell.isRoad) {
        ctx.fillStyle = cell.isBridge ? '#8b5a2b' : '#d2b48c';
        ctx.fillRect(px, py, cellSize, cellSize);
      }
    }
  }

  for (const building of mapData.buildings) {
    const color = BUILDING_COLORS[building.type] || '#888888';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = color;

    if (building.type === 'TOWN_WELL') {
      const centerX = mapX + building.x * cellSize + (building.width * cellSize) / 2;
      const centerY = mapY + building.y * cellSize + (building.height * cellSize) / 2;
      const radius = Math.max(0, (Math.min(building.width, building.height) * cellSize) / 2 - 1);
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(
        mapX + building.x * cellSize + 1,
        mapY + building.y * cellSize + 1,
        building.width * cellSize - 2,
        building.height * cellSize - 2
      );
    }
    
    ctx.restore();
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;

    if (building.type === 'TOWN_WELL') {
      const centerX = mapX + building.x * cellSize + (building.width * cellSize) / 2;
      const centerY = mapY + building.y * cellSize + (building.height * cellSize) / 2;
      const radius = Math.max(0, (Math.min(building.width, building.height) * cellSize) / 2 - 1);
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(
        mapX + building.x * cellSize + 1,
        mapY + building.y * cellSize + 1,
        building.width * cellSize - 2,
        building.height * cellSize - 2
      );
    }

    if (options.selectedBuildingId === building.id && options.setStyle) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,0,0,0.9)';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        mapX + building.x * cellSize + 1.5,
        mapY + building.y * cellSize + 1.5,
        building.width * cellSize - 3,
        building.height * cellSize - 3
      );
      ctx.restore();
    }
    if (building.width * cellSize > 32 && building.height * cellSize > 24) {
      ctx.fillStyle = '#111111';
      ctx.font = `${Math.max(10, Math.floor(cellSize * 0.35))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = BUILDING_LABELS[building.type] || building.name;
      ctx.fillText(
        label,
        mapX + building.x * cellSize + (building.width * cellSize) / 2,
        mapY + building.y * cellSize + (building.height * cellSize) / 2
      );
    }
  }

  if (config.hasGrid) {
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += 1) {
      ctx.beginPath();
      ctx.moveTo(mapX + i * cellSize, mapY);
      ctx.lineTo(mapX + i * cellSize, mapY + size * cellSize);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mapX, mapY + i * cellSize);
      ctx.lineTo(mapX + size * cellSize, mapY + i * cellSize);
      ctx.stroke();
    }
  }

  const captionText = '1マス = 5フィート';
  const cityNameText = config.cityName || generateCityName(config.seed, createSeededRng(config.seed || 'default-seed'));
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(cityNameText, width / 2, padding / 2);

  ctx.font = '14px sans-serif';
  const captionWidth = ctx.measureText(captionText).width;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(captionText, width - padding - captionWidth, height - padding);
}

function App() {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [mapData, setMapData] = useState(() => createMapData(DEFAULT_CONFIG));
  const [selectedBuildingId, setSelectedBuildingId] = useState(null);
  const [jsonImportError, setJsonImportError] = useState('');
  const [canvasSize, setCanvasSize] = useState({ width: 760, height: 760 });
  const canvasRef = useRef(null);
  const canvasWrapperRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setMapData(createMapData(config));
    setSelectedBuildingId(null);
  }, [config]);

  useEffect(() => {
    const wrapper = canvasWrapperRef.current;
    if (!wrapper) return;

    const updateCanvasSize = () => {
      const width = Math.max(0, wrapper.clientWidth);
      const height = Math.max(0, wrapper.clientHeight);
      const size = Math.min(width, height);
      setCanvasSize((prev) => {
        if (prev.width === size && prev.height === size) return prev;
        return { width: size, height: size };
      });
    };

    updateCanvasSize();

    const resizeObserver = new ResizeObserver(updateCanvasSize);
    resizeObserver.observe(wrapper);
    window.addEventListener('resize', updateCanvasSize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateCanvasSize);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mapData) return;
    const width = canvasSize.width;
    const height = canvasSize.height;
    if (width === 0 || height === 0) return;
    drawMapOnCanvas(canvas, mapData, config, width, height, {
      dpr: window.devicePixelRatio || 1,
      setStyle: true,
      selectedBuildingId: selectedBuildingId,
    });
  }, [mapData, config.hasGrid, selectedBuildingId, canvasSize]);

  const handleExportImage = () => {
    const size = mapData.grid.length;
    const exportCellSize = 72;
    const padding = 72;
    const exportSize = size * exportCellSize;
    const exportWidth = exportSize + padding * 2;
    const exportHeight = exportSize + padding * 2;
    const exportCanvas = document.createElement('canvas');
    drawMapOnCanvas(exportCanvas, mapData, config, exportWidth, exportHeight, {
      dpr: 1,
      setStyle: false,
      padding,
      selectedBuildingId: null,
    });
    const url = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.cityName || 'city-map'}.png`;
    a.click();
  };

  const selectedBuilding = useMemo(
    () => mapData.buildings.find((building) => building.id === selectedBuildingId) || null,
    [mapData.buildings, selectedBuildingId]
  );

  const regenerate = () => {
    const newSeed = generateRandomSeed();
    setConfig((prevConfig) => ({ ...prevConfig, seed: newSeed }));
  };

  const handleCanvasClick = (event) => {
    const canvas = canvasRef.current;
    if (!canvas || !mapData) return;
    const rect = canvas.getBoundingClientRect();
    const size = mapData.grid.length;
    const width = rect.width;
    const height = rect.height;
    const padding = Math.max(24, Math.floor(Math.min(width, height) * 0.08));
    const availableSize = Math.min(width, height) - padding * 2;
    const cellSize = Math.floor(availableSize / size);
    const mapSize = cellSize * size;
    const extra = Math.min(width, height) - padding * 2 - mapSize;
    const baseOffset = padding + Math.floor(extra / 2);
    const clickX = event.clientX - rect.left - baseOffset;
    const clickY = event.clientY - rect.top - baseOffset;
    const x = Math.floor(clickX / cellSize);
    const y = Math.floor(clickY / cellSize);
    if (x < 0 || y < 0 || x >= size || y >= size) {
      setSelectedBuildingId(null);
      return;
    }
    const hit = mapData.buildings.find(
      (building) => x >= building.x && x < building.x + building.width && y >= building.y && y < building.y + building.height
    );
    setSelectedBuildingId(hit ? hit.id : null);
  };

  const handleExportJson = () => {
    const payload = {
      version: '1.2',
      meta: {
        cityName: config.cityName || generateCityName(config.seed, createSeededRng(config.seed || 'default-seed')),
        seed: config.seed,
        createdAt: new Date().toISOString(),
      },
      config: {
        size: config.size,
        gridDimension: getGridSize(config.size),
        scaleFeetPerCell: 5,
        terrain: config.terrain,
        security: config.security,
        density: config.density,
        hasGrid: config.hasGrid,
        majorCounts: config.majorCounts,
        specials: config.specials,
      },
      features: mapData.buildings,
      buildings: mapData.buildings,
      grid: buildExportGrid(mapData.grid),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.meta.cityName || 'city-map'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    setJsonImportError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = ''; 
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.config || !parsed.grid || !(parsed.features || parsed.buildings)) {
        throw new Error('JSON形式が正しくありません。');
      }
      setConfig({
        cityName: parsed.meta?.cityName || config.cityName,
        seed: parsed.meta?.seed || config.seed,
        size: parsed.config.size || config.size,
        terrain: parsed.config.terrain || config.terrain,
        security: parsed.config.security || config.security,
        density: parsed.config.density ?? config.density,
        hasGrid: parsed.config.hasGrid ?? config.hasGrid,
        majorCounts: parsed.config.majorCounts || config.majorCounts,
        specials: parsed.config.specials || config.specials,
      });
      setMapData({
        grid: parsed.grid.map((row) => row.map((cell) => ({ ...cell }))),
        buildings: parsed.features || parsed.buildings,
      });
      setSelectedBuildingId(null);
    } catch (error) {
      setJsonImportError(error.message || 'JSONの読み込みに失敗しました。');
    }
  };

  const gmNotes = mapData.buildings
    .filter((b) => FLAVOR_BUILDING_TYPES.includes(b.type))
    .map(
      (b) => `- ${b.name} (${BUILDING_LABELS[b.type] || b.type})\n  - 主なNPC: ${b.npc?.name || '不明'} (${b.npc?.race || '不明'})\n  - 特徴: ${b.npc?.traits || 'なし'}\n  - 噂: ${b.rumor || 'なし'}\n  - 品質: ${b.quality || '標準'}\n`
    )
    .join('\n');

  return (
    <div className="App">
      <div className="app-layout">
        <aside className="sidebar">
          <h1>Town Generator</h1>
          <section className="panel">
            <h2>基本情報</h2>
            <label>
              街の名前
              <input
                value={config.cityName}
                onChange={(e) => setConfig({ ...config, cityName: e.target.value })}
                placeholder="自動生成されます"
              />
            </label>
            <label>
              シード値
              <input
                value={config.seed}
                onChange={(e) => setConfig({ ...config, seed: e.target.value })}
                placeholder="シード値を入力"
              />
            </label>
          </section>

          <section className="panel">
            <h2>生成パラメーター</h2>
            <label>
              街の規模
              <select
                value={config.size}
                onChange={(e) => setConfig({ ...config, size: e.target.value })}
              >
                {SIZE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              地形
              <select
                value={config.terrain}
                onChange={(e) => setConfig({ ...config, terrain: e.target.value })}
              >
                {TERRAIN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              治安
              <select
                value={config.security}
                onChange={(e) => setConfig({ ...config, security: e.target.value })}
              >
                {SECURITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              建築密度 {Math.round(config.density * 100)}%
              <input
                type="range"
                min="0.1"
                max="0.8"
                step="0.05"
                value={config.density}
                onChange={(e) => setConfig({ ...config, density: Number(e.target.value) })}
              />
            </label>
          </section>

          <section className="panel">
            <h2>主要施設</h2>
            <label>
              城
              <input
                type="number"
                min="0"
                max="1"
                value={config.majorCounts.castle}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, castle: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              領主の館
              <input
                type="number"
                min="0"
                max="1"
                value={config.majorCounts.manor}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, manor: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              酒場
              <input
                type="number"
                min="0"
                max="5"
                value={config.majorCounts.tavern}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, tavern: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              宿屋
              <input
                type="number"
                min="0"
                max="5"
                value={config.majorCounts.inn}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, inn: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              寺院
              <input
                type="number"
                min="0"
                max="2"
                value={config.majorCounts.cathedral}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, cathedral: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              市場
              <input
                type="number"
                min="0"
                max="2"
                value={config.majorCounts.marketplace}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, marketplace: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              ギルド
              <input
                type="number"
                min="0"
                max="2"
                value={config.majorCounts.guildhall}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    majorCounts: { ...config.majorCounts, guildhall: Number(e.target.value) },
                  })
                }
              />
            </label>
          </section>

          <section className="panel">
            <h2>屋外・特殊エリア</h2>
            {Object.entries(config.specials).map(([key, value]) => (
              <label key={key} className="toggle-row">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      specials: { ...config.specials, [key]: e.target.checked },
                    })
                  }
                />
                {BUILDING_LABELS[key.toUpperCase()] || key}
              </label>
            ))}
          </section>

          <section className="panel actions">
            <button type="button" onClick={regenerate} className="primary-button">
              再生成
            </button>
            <button type="button" onClick={handleExportImage}>
              PNG出力
            </button>
            <button type="button" onClick={handleExportJson}>
              JSON出力
            </button>
            <button type="button" onClick={handleImportClick}>
              JSON読み込み
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            {jsonImportError && <div className="error">{jsonImportError}</div>}
          </section>
        </aside>

        <main className="main-pane">
          <section className="canvas-panel">
            <div className="canvas-header">
              <h2>マップ</h2>
              <label className="grid-toggle">
                <input
                  type="checkbox"
                  checked={config.hasGrid}
                  onChange={(e) => setConfig({ ...config, hasGrid: e.target.checked })}
                />
                グリッド線を表示
              </label>
            </div>
            <div className="legend-wrapper">
              <div className="legend-header">地形凡例</div>
              <div className="legend">
                <div className="legend-item">
                  <span className="legend-swatch water" /> 水域
                </div>
                <div className="legend-item">
                  <span className="legend-swatch forest" /> 森林
                </div>
                <div className="legend-item">
                  <span className="legend-swatch hill" /> 丘陵
                </div>
                <div className="legend-item">
                  <span className="legend-swatch cliff" /> 崖
                </div>
                <div className="legend-item">
                  <span className="legend-swatch ground" /> 平地
                </div>
                <div className="legend-item">
                  <span className="legend-swatch bridge" /> 橋
                </div>
                <div className="legend-item">
                  <span className="legend-swatch road" /> 道路
                </div>
              </div>
            </div>
            <div className="canvas-frame">
              <div ref={canvasWrapperRef} className="canvas-wrapper">
                <canvas ref={canvasRef} className="map-canvas" onClick={handleCanvasClick} />
              </div>
            </div>
          </section>

          <section className="inspector">
            <h2>情報</h2>
            {selectedBuilding ? (
              <div className="inspector-card">
                <h3>{selectedBuilding.name}</h3>
                <p>
                  分類: {BUILDING_LABELS[selectedBuilding.type] || selectedBuilding.type} / サイズ: {selectedBuilding.width}×{selectedBuilding.height}
                </p>
                {selectedBuilding.npc && (
                  <div>
                    <h4>主要NPC</h4>
                    <p>{selectedBuilding.npc.name} ({selectedBuilding.npc.race}) - {selectedBuilding.npc.traits}</p>
                  </div>
                )}
                <div>
                  <h4>噂・クエストフック</h4>
                  <p>{selectedBuilding.rumor || 'なし'}</p>
                </div>
                <div>
                  <h4>品質・価格帯</h4>
                  <p>{selectedBuilding.quality || '標準'}</p>
                </div>
              </div>
            ) : (
              <div className="inspector-card empty">
                <p>建物をクリックすると詳細を表示します。</p>
              </div>
            )}

            <div className="gm-notes">
              <h3>ノート</h3>
              <textarea readOnly value={gmNotes} rows={12} />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
