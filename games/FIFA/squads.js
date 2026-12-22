// Each player is [name, position, horizontal centre, vertical centre] on the reference canvas.
// Cards run from 01 to 11 in reveal order. Each rival is from the same era and team type.
const SQUADS = [
  {
    id: "010", team: "Real Madrid", era: "2005–2015", formation: "4-2-3-1",
    rivals: ["FC Barcelona","Manchester United","Bayern Munich","AC Milan","Chelsea","Juventus","Arsenal","Inter Milan","Liverpool"],
    players: [
      ["Iker Casillas","GK",540,1607],
      ["Marcelo","LB",170,1283],
      ["Sergio Ramos","CB",417,1330],
      ["Pepe","CB",663,1330],
      ["Dani Carvajal","RB",910,1283],
      ["Xabi Alonso","DM",399,1035],
      ["Luka Modric","CM",681,1035],
      ["Cristiano Ronaldo","LW",233,777],
      ["Mesut Ozil","AM",540,777],
      ["Gareth Bale","RW",847,777],
      ["Karim Benzema","ST",540,515]
    ]
  },
  {
    id: "003", team: "Italy", era: "2005–2015", formation: "4-3-1-2",
    rivals: ["France","Spain","Germany","Portugal","Netherlands","England","Argentina","Brazil"],
    players: [
      ["Gianluigi Buffon","GK",540,1607],
      ["Fabio Grosso","LB",170,1283],
      ["Giorgio Chiellini","CB",417,1330],
      ["Fabio Cannavaro","CB",663,1330],
      ["Gianluca Zambrotta","RB",910,1283],
      ["Gennaro Gattuso","CM",240,981],
      ["Andrea Pirlo","DM",540,1050],
      ["Mauro Camoranesi","CM",840,981],
      ["Francesco Totti","AM",540,778],
      ["Antonio Cassano","FW",395,518],
      ["Luca Toni","ST",685,518]
    ]
  },
  {
    id: "005", team: "Paris Saint-Germain", era: "1995–2005", formation: "4-4-2",
    rivals: ["AS Monaco","Marseille","Lyon","AC Milan","Juventus","Real Madrid","FC Barcelona","Arsenal","Manchester United"],
    players: [
      ["Bernard Lama","GK",540,1607],
      ["Gabriel Heinze","LB",170,1283],
      ["Alain Roche","CB",417,1330],
      ["Bruno Ngotty","CB",663,1330],
      ["Jimmy Algerino","RB",910,1283],
      ["Ronaldinho","LW",186,889],
      ["Paul Le Guen","DM",422,945],
      ["Vincent Guerin","CM",658,945],
      ["Jerome Leroy","RW",894,889],
      ["Rai","FW",395,559],
      ["Pauleta","ST",685,543]
    ]
  },
  {
    id: "007", team: "AS Roma", era: "2015–2027", formation: "3-4-2-1",
    rivals: ["Inter Milan","Juventus","AC Milan","SSC Napoli","Lazio","Atletico Madrid","Liverpool","Tottenham Hotspur"],
    players: [
      ["Alisson","GK",540,1610],
      ["Kostas Manolas","CB",241,1312],
      ["Chris Smalling","CB",540,1337],
      ["Gianluca Mancini","CB",839,1312],
      ["Aleksandar Kolarov","LB",188,999],
      ["Daniele De Rossi","DM",423,1054],
      ["Radja Nainggolan","CM",657,1054],
      ["Alessandro Florenzi","RB",892,999],
      ["Paulo Dybala","AM",386,788],
      ["Mohamed Salah","AM",694,788],
      ["Edin Dzeko","ST",540,513]
    ]
  },
  {
    id: "017", team: "Liverpool", era: "2005–2015", formation: "4-2-3-1",
    rivals: ["Manchester United","Chelsea","Arsenal","Manchester City","Tottenham Hotspur","Real Madrid","AC Milan","FC Barcelona"],
    players: [
      ["Pepe Reina","GK",540,1607],
      ["Fabio Aurelio","LB",170,1283],
      ["Daniel Agger","CB",417,1330],
      ["Jamie Carragher","CB",663,1330],
      ["Glen Johnson","RB",910,1283],
      ["Javier Mascherano","DM",399,1035],
      ["Xabi Alonso","CM",681,1035],
      ["Raheem Sterling","LW",233,777],
      ["Steven Gerrard","AM",540,777],
      ["Dirk Kuyt","RW",847,777],
      ["Luis Suarez","ST",540,515]
    ]
  },
  {
    id: "019", team: "Brazil", era: "1995–2005", formation: "4-4-2",
    rivals: ["Argentina","France","Italy","Portugal","Germany","Netherlands","Spain","England"],
    players: [
      ["Claudio Taffarel","GK",540,1607],
      ["Roberto Carlos","LB",170,1283],
      ["Aldair","CB",417,1330],
      ["Lucio","CB",663,1330],
      ["Cafu","RB",910,1283],
      ["Rivaldo","LW",186,889],
      ["Dunga","DM",422,945],
      ["Juninho Paulista","CM",658,945],
      ["Ronaldinho","RW",894,889],
      ["Romario","FW",395,559],
      ["Ronaldo Nazario","ST",685,543]
    ]
  }
];

