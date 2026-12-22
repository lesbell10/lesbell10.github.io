'use strict';
// Archive spellings and established football names. Ambiguous spellings are qualified by player ID.
const FOOTBALL_NAMES=Object.freeze({
  "139068|da Cunha":"Nani", // da Cunha
  "146530|da Silva":"Dani Alves", // da Silva
  "168609|Souza Filho":"Miranda", // Souza Filho
  "176676|da Silva":"Marcelo", // da Silva
  "176769|Goncalves Oliveira":"Jonas", // Goncalves Oliveira
  "179844|Silva Costa":"Diego Costa", // Silva Costa
  "179944|Moreira Marinho":"David Luiz", // Moreira Marinho
  "180403|da Silva":"Willian", // da Silva
  "187961|M. Junior":"Paulinho", // M. Junior
  "189242|Coutinho Correia":"Coutinho", // Coutinho Correia
  "190483|de Souza":"Douglas Costa", // de Souza
  "197781|Alarcon Suarez":"Isco", // Alarcon Suarez
  "197965|Afonso Fernandes":"Pizzi", // Afonso Fernandes
  "198329|Moreno Machado":"Rodrigo", // Moreno Machado
  "201942|de Oliveira":"Firmino", // de Oliveira
  "202651|Fernandez Saez":"Suso", // Fernandez Saez
  "210282|Silva Peres":"Bruno Peres", // Silva Peres
  "210736|dos Santos":"Emerson", // dos Santos
  "212814|Costa Eduardo":"Joao Mario", // Costa Eduardo
  "216547|Ferreira Silva":"Rafa", // Ferreira Silva
  "230658|Oliveira Melo":"Arthur", // Oliveira Melo
  "233927|Lucas Paqueta":"Paqueta", // Lucas Paqueta
  "241184|Firpo Adames":"Junior Firpo", // Firpo Adames
  "244393|del Fraile":"Villar", // del Fraile
  "A. Di Maria":"Di Maria", // A. Di Maria
  "A. Mac Allister":"Mac Allister", // A. Mac Allister
  "Adriano":"Adriano", // Adriano
  "Adrien S. Perruchet Silva":"Silva", // Adrien S. Perruchet Silva
  "Adrien Sebastian Perruchet Silva":"Silva", // Adrien Sebastian Perruchet Silva
  "Aduriz Zubeldia":"Aduriz", // Aduriz Zubeldia
  "Afonso Fernandes":"Pizzi", // Afonso Fernandes
  "Alarcon Suarez":"Isco", // Alarcon Suarez
  "Alba Ramos":"Alba", // Alba Ramos
  "Albert Mboyo Sambi Lokonga":"Sambi Lokonga", // Albert Mboyo Sambi Lokonga
  "Albert Sambi Lokonga":"Sambi Lokonga", // Albert Sambi Lokonga
  "Albiol Tortajada":"Albiol", // Albiol Tortajada
  "Aleix Garcia Serrano":"Aleix Garcia", // Aleix Garcia Serrano
  "Alessandro Del Piero":"Del Piero", // Alessandro Del Piero
  "Alex Nicolao Telles":"Alex Telles", // Alex Nicolao Telles
  "Alex Sandro Lobo Silva":"Alex Sandro", // Alex Sandro Lobo Silva
  "Alex Sandro":"Alex Sandro", // Alex Sandro
  "Alexis Mac Allister":"Mac Allister", // Alexis Mac Allister
  "Alisson Becker":"Alisson", // Alisson Becker
  "Alisson Ramses Becker":"Alisson", // Alisson Ramses Becker
  "Alisson":"Alisson", // Alisson
  "Almeida da Cunha":"Nani", // Almeida da Cunha
  "Alonso Mendoza":"Alonso", // Alonso Mendoza
  "Alvaro Borja Morata Martin":"Morata", // Alvaro Borja Morata Martin
  "Alves Carreira":"Alves", // Alves Carreira
  "Amad Diallo":"Amad", // Amad Diallo
  "Andreas Hugo Hoelgebaum Pereira":"Andreas Pereira", // Andreas Hugo Hoelgebaum Pereira
  "Andres Iniesta Lujan":"Iniesta", // Andres Iniesta Lujan
  "Andres Iniesta":"Iniesta", // Andres Iniesta
  "Angel Di Maria":"Di Maria", // Angel Di Maria
  "Angel Fabian Di Maria":"Di Maria", // Angel Fabian Di Maria
  "Antony Matheus dos Santos":"Antony", // Antony Matheus dos Santos
  "Antony":"Antony", // Antony
  "Aoas Correa":"Marquinhos", // Aoas Correa
  "Aritz Aduriz Zubeldia":"Aduriz", // Aritz Aduriz Zubeldia
  "Armindo Tue Na Bangna":"Bruma", // Armindo Tue Na Bangna
  "Arthur Henrique Ramos Oliveira Melo":"Arthur", // Arthur Henrique Ramos Oliveira Melo
  "Arthur Henrique Ramos de Oliveira Melo":"Arthur", // Arthur Henrique Ramos de Oliveira Melo
  "Arthur Tiotonio Pangaro":"Arthur Pangaro", // Arthur Tiotonio Pangaro
  "Asensio Willemsen":"Asensio", // Asensio Willemsen
  "Asier Del Horno":"Del Horno", // Asier Del Horno
  "Aspas Juncal":"Aspas", // Aspas Juncal
  "Azpilicueta Tanco":"Azpilicueta", // Azpilicueta Tanco
  "B. Brereton Diaz":"Brereton Diaz", // B. Brereton Diaz
  "B. Martins Indi":"Martins Indi", // B. Martins Indi
  "Bebeto":"Bebeto", // Bebeto
  "Bellerin Moruno":"Bellerin", // Bellerin Moruno
  "Ben Brereton Diaz":"Brereton Diaz", // Ben Brereton Diaz
  "Bernardo Mota Carvalho e Silva":"Silva", // Bernardo Mota Carvalho e Silva
  "Bernardo Mota Veiga de Carvalho e Silva":"Silva", // Bernardo Mota Veiga de Carvalho e Silva
  "Bernat Velasco":"Bernat", // Bernat Velasco
  "Borges da Silva":"Willian", // Borges da Silva
  "Borja Lopez Menendez":"Borja Lopez", // Borja Lopez Menendez
  "Brahim Abdelkader Diaz":"Brahim", // Brahim Abdelkader Diaz
  "Brahim Diaz":"Brahim", // Brahim Diaz
  "Bremer":"Bremer", // Bremer
  "Bruno Martins Indi":"Martins Indi", // Bruno Martins Indi
  "Bruno da Silva Peres":"Peres", // Bruno da Silva Peres
  "Busquets Burgos":"Busquets", // Busquets Burgos
  "C. Ronaldo dos Santos Aveiro":"Ronaldo", // C. Ronaldo dos Santos Aveiro
  "Cafu":"Cafu", // Cafu
  "Carles Perez Sayol":"Carles Perez", // Carles Perez Sayol
  "Carlos Henrique Casemiro":"Casemiro", // Carlos Henrique Casemiro
  "Carlos Henrique Casimiro":"Casemiro", // Carlos Henrique Casimiro
  "Carlos Henrique Venancio Casimiro":"Casemiro", // Carlos Henrique Venancio Casimiro
  "Carvajal Ramos":"Carvajal", // Carvajal Ramos
  "Casemiro":"Casemiro", // Casemiro
  "Castillejo Azuaga":"Castillejo", // Castillejo Azuaga
  "Ceballos Fernandez":"Ceballos", // Ceballos Fernandez
  "Cesar Azpilicueta Tanco":"Azpilicueta", // Cesar Azpilicueta Tanco
  "Cesar Bahena Jr":"Bahena", // Cesar Bahena Jr
  "Cesc Fabregas":"Fabregas", // Cesc Fabregas
  "Charles De Ketelaere":"De Ketelaere", // Charles De Ketelaere
  "Chicharito":"Chicharito", // Chicharito
  "Cho Hyun-taek":"Cho", // Cho Hyun-taek
  "Costa Eduardo":"J. Mario", // Costa Eduardo
  "Coutinho Correia":"Coutinho", // Coutinho Correia
  "Cristian Casseres Jr.":"Casseres", // Cristian Casseres Jr.
  "Cristiano Ronaldo Dos Santos Aveiro":"Ronaldo", // Cristiano Ronaldo Dos Santos Aveiro
  "Cristiano Ronaldo dos Santos Aveiro":"Ronaldo", // Cristiano Ronaldo dos Santos Aveiro
  "Cristiano Ronaldo":"Ronaldo", // Cristiano Ronaldo
  "Cristo Gonzalez Perez":"Cristo", // Cristo Gonzalez Perez
  "D. de Gea":"de Gea", // D. de Gea
  "Dalot Teixeira":"Dalot", // Dalot Teixeira
  "Dani Alves da Silva":"Alves", // Dani Alves da Silva
  "Dani Alves":"Dani Alves", // Dani Alves
  "Dani Parejo Munoz":"Parejo", // Dani Parejo Munoz
  "Dani":"Dani", // Dani
  "Daniel Alves da Silva":"Dani Alves", // Daniel Alves da Silva
  "Daniel Carvajal Ramos":"Carvajal", // Daniel Carvajal Ramos
  "Daniel Ceballos Fernandez":"Ceballos", // Daniel Ceballos Fernandez
  "Daniel Parejo Munoz":"Parejo", // Daniel Parejo Munoz
  "Daniel van Buyten":"van Buyten", // Daniel van Buyten
  "Daniele De Rossi":"De Rossi", // Daniele De Rossi
  "Danilo Luiz da Silva":"Danilo", // Danilo Luiz da Silva
  "David De Gea Quintana":"de Gea", // David De Gea Quintana
  "David De Gea":"de Gea", // David De Gea
  "David Josue Jimenez Silva":"Silva", // David Josue Jimenez Silva
  "David Luiz Moreira Marinho":"David Luiz", // David Luiz Moreira Marinho
  "David Luiz":"David Luiz", // David Luiz
  "David Raya Martin":"Raya", // David Raya Martin
  "David de Gea Quintana":"de Gea", // David de Gea Quintana
  "David de Gea":"de Gea", // David de Gea
  "Dayne St. Clair":"St. Clair", // Dayne St. Clair
  "De Ketelaere":"De Ketelaere", // De Ketelaere
  "Deco":"Deco", // Deco
  "Denis Marques do Nascimento":"Denis Marques", // Denis Marques do Nascimento
  "Deulofeu Lazaro":"Deulofeu", // Deulofeu Lazaro
  "Diaz Mejia":"Mariano", // Diaz Mejia
  "Dida":"Dida", // Dida
  "Diego Alves Carreira":"Alves", // Diego Alves Carreira
  "Diego Lopez Rodriguez":"Lopez", // Diego Lopez Rodriguez
  "Diego da Silva Costa":"Costa", // Diego da Silva Costa
  "Diogo Jose Teixeira da Silva":"Jota", // Diogo Jose Teixeira da Silva
  "Donny van de Beek":"van de Beek", // Donny van de Beek
  "Douglas Costa de Souza":"Costa", // Douglas Costa de Souza
  "Douglas Luiz Soares de Paulo":"Douglas Luiz", // Douglas Luiz Soares de Paulo
  "Dunga":"Dunga", // Dunga
  "Dyego Wilverson Ferreira Sousa":"Dyego Sousa", // Dyego Wilverson Ferreira Sousa
  "E. Garcia Martret":"Garcia", // E. Garcia Martret
  "E. Smith Rowe":"Smith Rowe", // E. Smith Rowe
  "Ederson Moraes":"Ederson", // Ederson Moraes
  "Ederson Santana de Moraes":"Ederson", // Ederson Santana de Moraes
  "Ederson":"Ederson", // Ederson
  "Eduardo Alves da Silva":"Eduardo", // Eduardo Alves da Silva
  "Eduardo da Silva":"Eduardo", // Eduardo da Silva
  "Edwin van der Sar":"van der Sar", // Edwin van der Sar
  "Emerson Aparecido Leite de Souza Junior":"Emerson", // Emerson Aparecido Leite de Souza Junior
  "Emerson Palmieri dos Santos":"Emerson", // Emerson Palmieri dos Santos
  "Emerson Palmieri":"Emerson", // Emerson Palmieri
  "Emerson Royal":"Emerson", // Emerson Royal
  "Emile Smith Rowe":"Smith Rowe", // Emile Smith Rowe
  "Epeli Bokadi Valevou":"Epeli Valevou", // Epeli Bokadi Valevou
  "Eric Garcia Martret":"Garcia", // Eric Garcia Martret
  "F. Dja Djedje":"Dja Djedje", // F. Dja Djedje
  "Fabian Ruiz Pena":"Fabian", // Fabian Ruiz Pena
  "Fabinho":"Fabinho", // Fabinho
  "Fabio Henrique Tavares":"Fabinho", // Fabio Henrique Tavares
  "Fabregas i Soler":"Fabregas", // Fabregas i Soler
  "Felix Sequeira":"Felix", // Felix Sequeira
  "Fernandez Iglesias":"Nacho", // Fernandez Iglesias
  "Fernandez Saez":"Suso", // Fernandez Saez
  "Fernandinho":"Fernandinho", // Fernandinho
  "Fernando Luiz Rosa":"Fernandinho", // Fernando Luiz Rosa
  "Fernando Luiz Roza":"Fernandinho", // Fernando Luiz Roza
  "Fernando Torres Sanz":"Torres", // Fernando Torres Sanz
  "Ferran Torres Garcia":"Torres", // Ferran Torres Garcia
  "Ferreira Silva":"Rafa", // Ferreira Silva
  "Filipe Luis Kasmirski":"Filipe Luis", // Filipe Luis Kasmirski
  "Filipe Luis":"Filipe Luis", // Filipe Luis
  "Firpo Adames":"Firpo", // Firpo Adames
  "Francesc Fabregas i Soler":"Fabregas", // Francesc Fabregas i Soler
  "Francesc Fabregas":"Fabregas", // Francesc Fabregas
  "Francisco Alarcon":"Isco", // Francisco Alarcon
  "Francisco Jose Garcia Torres":"Fran Garcia", // Francisco Jose Garcia Torres
  "Francisco Roman Alarcon Suarez":"Isco", // Francisco Roman Alarcon Suarez
  "Franck Dja Djedje":"Dja Djedje", // Franck Dja Djedje
  "Fred":"Fred", // Fred
  "Frenkie de Jong":"de Jong", // Frenkie de Jong
  "Gabriel Armando de Abreu":"Gabriel Paulista", // Gabriel Armando de Abreu
  "Gabriel Barbosa Almeida":"Gabriel Barbosa", // Gabriel Barbosa Almeida
  "Gabriel De Sousa Barros":"Gabriel Barros", // Gabriel De Sousa Barros
  "Gabriel Fernando de Jesus":"Gabriel Jesus", // Gabriel Fernando de Jesus
  "Gabriel Magalhaes":"Gabriel", // Gabriel Magalhaes
  "Gabriel Teodoro Martinelli Silva":"Martinelli", // Gabriel Teodoro Martinelli Silva
  "Gabriel dos S. Magalhaes":"Gabriel", // Gabriel dos S. Magalhaes
  "Gabriel dos Santos Magalhaes":"Gabriel", // Gabriel dos Santos Magalhaes
  "Garcia Martret":"Garcia", // Garcia Martret
  "Gavi":"Gavi", // Gavi
  "Gaya Pena":"Gaya", // Gaya Pena
  "Gea Quintana":"de Gea", // Gea Quintana
  "Gerard Deulofeu Lazaro":"Deulofeu", // Gerard Deulofeu Lazaro
  "Gerard Moreno Balaguero":"Moreno", // Gerard Moreno Balaguero
  "Gerard Pique Bernabeu":"Pique", // Gerard Pique Bernabeu
  "Gerard Pique":"Pique", // Gerard Pique
  "Gerson Santos da Silva":"Gerson", // Gerson Santos da Silva
  "Giovani Lo Celso":"Lo Celso", // Giovani Lo Celso
  "Giovanni Di Lorenzo":"Di Lorenzo", // Giovanni Di Lorenzo
  "Giovanni van Bronckhorst":"van Bronckhorst", // Giovanni van Bronckhorst
  "Gleison Bremer Silva Nascimento":"Bremer", // Gleison Bremer Silva Nascimento
  "Goncalves Oliveira":"Jonas", // Goncalves Oliveira
  "Gonzalo Villar del Fraile":"Villar", // Gonzalo Villar del Fraile
  "Graeme Le Saux":"Le Saux", // Graeme Le Saux
  "Gregory van der Wiel":"van der Wiel", // Gregory van der Wiel
  "Guilherme Borges Guedes":"Gui", // Guilherme Borges Guedes
  "Gustavo Maia Da Silva":"Gustavo Maia", // Gustavo Maia Da Silva
  "H. Ben Arfa":"Ben Arfa", // H. Ben Arfa
  "Hannibal Mejbri":"Hannibal", // Hannibal Mejbri
  "Hatem Ben Arfa":"Ben Arfa", // Hatem Ben Arfa
  "Hector Bellerin Moruno":"Bellerin", // Hector Bellerin Moruno
  "Hector Junior Firpo Adames":"Firpo", // Hector Junior Firpo Adames
  "Hernandez Cascante":"Rodri", // Hernandez Cascante
  "Heung-Min Son":"Son", // Heung-Min Son
  "Heung-min Son":"Son", // Heung-min Son
  "Hulk":"Hulk", // Hulk
  "Hwang Hee-Chan":"Hwang", // Hwang Hee-Chan
  "Hwang In-Beom":"Hwang", // Hwang In-Beom
  "Iago Aspas Juncal":"Aspas", // Iago Aspas Juncal
  "Iago Bento Fernandes":"Iago", // Iago Bento Fernandes
  "Ignacio Monreal Eraso":"Monreal", // Ignacio Monreal Eraso
  "Iniesta Lujan":"Iniesta", // Iniesta Lujan
  "Iniesta":"Iniesta", // Iniesta
  "Inigo Martinez Berridi":"Martinez", // Inigo Martinez Berridi
  "Isco":"Isco", // Isco
  "Israel Salazar Piriz":"Salazar", // Israel Salazar Piriz
  "J. Strand Larsen":"Strand Larsen", // J. Strand Larsen
  "J. Vennegoor of Hesselink":"Vennegoor of Hesselink", // J. Vennegoor of Hesselink
  "Jan Paul van Hecke":"van Hecke", // Jan Paul van Hecke
  "Jan Vennegoor of Hesselink":"Vennegoor of Hesselink", // Jan Vennegoor of Hesselink
  "Javier Hernandez":"Chicharito", // Javier Hernandez
  "Javier Martinez Aginaga":"Martinez", // Javier Martinez Aginaga
  "Javier Sanchez de Felipe":"Javi Sanchez", // Javier Sanchez de Felipe
  "Jese Rodriguez Ruiz":"Jese", // Jese Rodriguez Ruiz
  "Jese":"Jese", // Jese
  "Jesus Joaquin Fernandez Saez de la Torre":"Suso", // Jesus Joaquin Fernandez Saez de la Torre
  "Jesus Joaquin Fernandez Saez":"Suso", // Jesus Joaquin Fernandez Saez
  "Jimenez Silva":"Silva", // Jimenez Silva
  "Joao Felix Sequeira":"Felix", // Joao Felix Sequeira
  "Joao Fernando Monteiro Siqueira":"Joao Fernando", // Joao Fernando Monteiro Siqueira
  "Joao Maria Lobo Alves Palhinha Goncalves":"Palhinha", // Joao Maria Lobo Alves Palhinha Goncalves
  "Joao Maria Palhinha Goncalves":"Palhinha", // Joao Maria Palhinha Goncalves
  "Joao Mario N. Costa Eduardo":"J. Mario", // Joao Mario N. Costa Eduardo
  "Joao Mario Naval Costa Eduardo":"J. Mario", // Joao Mario Naval Costa Eduardo
  "Joao Miranda de Souza Filho":"Miranda", // Joao Miranda de Souza Filho
  "Joedson Dos Santos":"Dequinha", // Joedson Dos Santos
  "Joel Lopez Salguero":"Joel Lopez", // Joel Lopez Salguero
  "Jonas Goncalves Oliveira":"Jonas", // Jonas Goncalves Oliveira
  "Jordi Alba Ramos":"Alba", // Jordi Alba Ramos
  "Jordi Alba":"Alba", // Jordi Alba
  "Jorge Luiz Frello Filho":"Jorginho", // Jorge Luiz Frello Filho
  "Jorge Resurreccion Merodio":"Koke", // Jorge Resurreccion Merodio
  "Jorge Resurreccion":"Koke", // Jorge Resurreccion
  "Jorgen Strand Larsen":"Strand Larsen", // Jorgen Strand Larsen
  "Jorginho":"Jorginho", // Jorginho
  "Jose Angel Esmoris Tasende":"Angelino", // Jose Angel Esmoris Tasende
  "Jose Antonio Reyes Calderon":"Reyes", // Jose Antonio Reyes Calderon
  "Jose Aurelio Suarez Garcia":"Jose Suarez", // Jose Aurelio Suarez Garcia
  "Jose Diogo Dalot Teixeira":"Dalot", // Jose Diogo Dalot Teixeira
  "Jose Ignacio Fernandez Iglesias":"Nacho", // Jose Ignacio Fernandez Iglesias
  "Jose Luis Gaya Pena":"Gaya", // Jose Luis Gaya Pena
  "Jose Maria Gimenez de Vargas":"Gimenez", // Jose Maria Gimenez de Vargas
  "Jose Miguel Santos Marin":"Josemi Santos", // Jose Miguel Santos Marin
  "Jose Ndong Machin Dicombo":"Pepin Machin", // Jose Ndong Machin Dicombo
  "Jose Paulo Bezerra M. Junior":"Paulinho", // Jose Paulo Bezerra M. Junior
  "Jose Paulo Bezerra Maciel Junior":"Paulinho", // Jose Paulo Bezerra Maciel Junior
  "Jose Paulo Bezzera Maciel Junior":"Paulinho", // Jose Paulo Bezzera Maciel Junior
  "Joselu":"Joselu", // Joselu
  "Juan Bernat Velasco":"Bernat", // Juan Bernat Velasco
  "Juan Brandariz Movilla":"Chumi", // Juan Brandariz Movilla
  "Juan Manuel Mata Garcia":"Mata", // Juan Manuel Mata Garcia
  "Juanfran":"Juanfran", // Juanfran
  "Julio Cesar Soares de Espindola":"J. Cesar", // Julio Cesar Soares de Espindola
  "Julio Cesar":"Julio Cesar", // Julio Cesar
  "Junior Jose Correia":"Ze Turbo", // Junior Jose Correia
  "Kaio Jorge Pinto Ramos":"Kaio Jorge", // Kaio Jorge Pinto Ramos
  "Kaka":"Kaka", // Kaka
  "Kang Joon-Hyuck":"Kang", // Kang Joon-Hyuck
  "Kayky da Silva Chagas":"Kayky", // Kayky da Silva Chagas
  "Kepler Laveran Lima Ferreira":"Pepe", // Kepler Laveran Lima Ferreira
  "Kepler Laveran de Lima Ferreira":"Pepe", // Kepler Laveran de Lima Ferreira
  "Kevin De Bruyne":"De Bruyne", // Kevin De Bruyne
  "Kevin Mac Allister":"Mac Allister", // Kevin Mac Allister
  "Kim Min Jae":"Kim", // Kim Min Jae
  "Kim Min-Jae":"Kim", // Kim Min-Jae
  "Kim Min-jae":"Kim", // Kim Min-jae
  "Kim Minjae":"Kim", // Kim Minjae
  "Kim Seung-Gyu":"Kim", // Kim Seung-Gyu
  "Kleper Laveran de Lima Ferreira":"Pepe", // Kleper Laveran de Lima Ferreira
  "Koke":"Koke", // Koke
  "Koni De Winter":"De Winter", // Koni De Winter
  "L. Gonzalez Pirez":"Gonzalez Pirez", // L. Gonzalez Pirez
  "L. Martinez Quarta":"Martinez Quarta", // L. Martinez Quarta
  "Leandro Gonzalez Pirez":"Gonzalez Pirez", // Leandro Gonzalez Pirez
  "Lee Chung-Yong":"Lee", // Lee Chung-Yong
  "Lee Gi-Hyuk":"Lee", // Lee Gi-Hyuk
  "Lee Han-Beom":"Lee", // Lee Han-Beom
  "Lee Hyun-Ju":"Lee", // Lee Hyun-Ju
  "Lee Jae-Sung":"Lee", // Lee Jae-Sung
  "Lee Kang-In":"Lee", // Lee Kang-In
  "Lee Kang-in":"Lee", // Lee Kang-in
  "Lee Tae-Seok":"Lee", // Lee Tae-Seok
  "Lee Young-Pyo":"Lee", // Lee Young-Pyo
  "Lee Young-pyo":"Lee", // Lee Young-pyo
  "Lionel Andres Messi Cuccitini":"Messi", // Lionel Andres Messi Cuccitini
  "Lionel Andres Messi Cuccittini":"Messi", // Lionel Andres Messi Cuccittini
  "Lionel Andres Messi":"Messi", // Lionel Andres Messi
  "Lionel Messi Cuccittini":"Messi", // Lionel Messi Cuccittini
  "Lionel Messi":"Messi", // Lionel Messi
  "Lopez Rodriguez":"Lopez", // Lopez Rodriguez
  "Lopez Sabata":"Lopez", // Lopez Sabata
  "Lucas Martinez Quarta":"Martinez Quarta", // Lucas Martinez Quarta
  "Lucas Perez Martinez":"Lucas Perez", // Lucas Perez Martinez
  "Lucas Silva Borges":"Lucas Silva", // Lucas Silva Borges
  "Lucas Tolentino Coelho de Lima":"Paqueta", // Lucas Tolentino Coelho de Lima
  "Luis Carlos Almeida da Cunha":"Nani", // Luis Carlos Almeida da Cunha
  "Luis Federico Lopez Andugar":"Luis Lopez", // Luis Federico Lopez Andugar
  "Luis Miguel Afonso Fernandes":"Pizzi", // Luis Miguel Afonso Fernandes
  "Luiz Frello Filho Jorge":"Jorginho", // Luiz Frello Filho Jorge
  "Luiz Gustavo Dias":"Luiz Gustavo", // Luiz Gustavo Dias
  "Luiz Gustavo":"Luiz Gustavo", // Luiz Gustavo
  "Luiz Rosa":"Fernandinho", // Luiz Rosa
  "Machin Perez":"Vitolo", // Machin Perez
  "Malcom Filipe Silva de Oliveira":"Malcom", // Malcom Filipe Silva de Oliveira
  "Marc-Andre ter Stegen":"ter Stegen", // Marc-Andre ter Stegen
  "Marcelo Vieira da Silva Junior":"Marcelo", // Marcelo Vieira da Silva Junior
  "Marcelo Vieira da Silva":"Marcelo", // Marcelo Vieira da Silva
  "Marcelo da Silva":"Marcelo", // Marcelo da Silva
  "Marcelo":"Marcelo", // Marcelo
  "Marco Asensio Willemsen":"Asensio", // Marco Asensio Willemsen
  "Marcos Alonso Mendoza":"Alonso", // Marcos Alonso Mendoza
  "Marcos Aoas Correa":"Marquinhos", // Marcos Aoas Correa
  "Mariano Diaz Mejia":"Mariano", // Mariano Diaz Mejia
  "Mario Rui Silva Duarte":"Mario Rui", // Mario Rui Silva Duarte
  "Mark van Bommel":"van Bommel", // Mark van Bommel
  "Marquinhos":"Marquinhos", // Marquinhos
  "Marten de Roon":"de Roon", // Marten de Roon
  "Martinelli Silva":"Martinelli", // Martinelli Silva
  "Martinez Aginaga":"Martinez", // Martinez Aginaga
  "Martinez Berridi":"Martinez", // Martinez Berridi
  "Mata Garcia":"Mata", // Mata Garcia
  "Matheus Cunha Queiroz":"Matheus Cunha", // Matheus Cunha Queiroz
  "Matheus Fernandes Siqueira":"Matheus Fernandes", // Matheus Fernandes Siqueira
  "Matheus Luiz Nunes":"Matheus Nunes", // Matheus Luiz Nunes
  "Matheus Pereira da Silva":"Matheus Pereira", // Matheus Pereira da Silva
  "Matthijs de Ligt":"de Ligt", // Matthijs de Ligt
  "Maxim De Cuyper":"De Cuyper", // Maxim De Cuyper
  "Maycon Araujo Silva":"Maycon", // Maycon Araujo Silva
  "Merino Zazon":"Merino", // Merino Zazon
  "Messi Cuccittini":"Messi", // Messi Cuccittini
  "Michele Di Gregorio":"Di Gregorio", // Michele Di Gregorio
  "Micky van de Ven":"van de Ven", // Micky van de Ven
  "Mikel Merino Zazon":"Merino", // Mikel Merino Zazon
  "Mikel Oyarzabal Ugarte":"Oyarzabal", // Mikel Oyarzabal Ugarte
  "Mo Salah":"Salah", // Mo Salah
  "Mohamed Aiman Moukhliss Agmir":"Moha", // Mohamed Aiman Moukhliss Agmir
  "Mohamed Amine Ben Hamida":"Ben Hamida", // Mohamed Amine Ben Hamida
  "Mohamed Hadj Mahmoud":"Hadj Mahmoud", // Mohamed Hadj Mahmoud
  "Mohamed Salah Ghaly":"Salah", // Mohamed Salah Ghaly
  "Mohamed Salah Hamed Mahrous Ghaly":"Salah", // Mohamed Salah Hamed Mahrous Ghaly
  "Mohamed Salah":"Salah", // Mohamed Salah
  "Monreal Eraso":"Monreal", // Monreal Eraso
  "Morata Martin":"Morata", // Morata Martin
  "Moreira Marinho":"D. Luiz", // Moreira Marinho
  "Moreno Balaguero":"Moreno", // Moreno Balaguero
  "Moreno Machado":"Rodrigo", // Moreno Machado
  "Nacho Fernandez":"Nacho", // Nacho Fernandez
  "Nacho":"Nacho", // Nacho
  "Nani":"Nani", // Nani
  "Nathan Allan de Souza":"Nathan", // Nathan Allan de Souza
  "Neymar Jr":"Neymar", // Neymar Jr
  "Neymar Jr.":"Neymar", // Neymar Jr.
  "Neymar Junior":"Neymar", // Neymar Junior
  "Neymar Santos Jr":"Neymar", // Neymar Santos Jr
  "Neymar da Silva Santos Jr.":"Neymar", // Neymar da Silva Santos Jr.
  "Neymar da Silva Santos Junior":"Neymar", // Neymar da Silva Santos Junior
  "Neymar":"Neymar", // Neymar
  "Nicolas Gonzalez Iglesias":"Nico Gonzalez", // Nicolas Gonzalez Iglesias
  "Nigel de Jong":"de Jong", // Nigel de Jong
  "Noel Lopez de la Fuente":"Noel Lopez", // Noel Lopez de la Fuente
  "Nolito":"Nolito", // Nolito
  "Norberto Murara Neto":"Neto", // Norberto Murara Neto
  "Oleguer Presas Renom":"Oleguer", // Oleguer Presas Renom
  "Oliveira Melo":"Arthur", // Oliveira Melo
  "Oscar Rodriguez Arnaiz":"Oscar", // Oscar Rodriguez Arnaiz
  "Oscar":"Oscar", // Oscar
  "Otavio Edmilson da Silva Monteiro":"Otavio", // Otavio Edmilson da Silva Monteiro
  "Oyarzabal Ugarte":"Oyarzabal", // Oyarzabal Ugarte
  "P. Gonzalez Lopez":"Pedri", // P. Gonzalez Lopez
  "Pablo Martin Paez Gavira Gavi":"Gavi", // Pablo Martin Paez Gavira Gavi
  "Pablo Martin Paez Gavira":"Gavi", // Pablo Martin Paez Gavira
  "Paez Gavira":"Gavi", // Paez Gavira
  "Palhinha Goncalves":"Palhinha", // Palhinha Goncalves
  "Parejo Munoz":"Parejo", // Parejo Munoz
  "Park Cheong-Hyo":"Park", // Park Cheong-Hyo
  "Park Ji-Sung":"Park", // Park Ji-Sung
  "Park Ji-sung":"Park", // Park Ji-sung
  "Park Jin-Seop":"Park", // Park Jin-Seop
  "Patrick Da Silva Ferreira Souza":"Patrick", // Patrick Da Silva Ferreira Souza
  "Pau Lopez Sabata":"Lopez", // Pau Lopez Sabata
  "Pauleta":"Pauleta", // Pauleta
  "Paulinho":"Paulinho", // Paulinho
  "Pedri":"Pedri", // Pedri
  "Pedro Antonio Pereira Goncalves":"Pote", // Pedro Antonio Pereira Goncalves
  "Pedro Goncalves":"Pote", // Pedro Goncalves
  "Pedro Gonzalez Lopez":"Pedri", // Pedro Gonzalez Lopez
  "Pedro Miguel Pauleta":"Pauleta", // Pedro Miguel Pauleta
  "Pedro Rodriguez Ledesma":"Pedro", // Pedro Rodriguez Ledesma
  "Pele":"Pele", // Pele
  "Pepe":"Pepe", // Pepe
  "Perruchet Silva":"Silva", // Perruchet Silva
  "Peter Gonzalez Carmona":"Peter Federico", // Peter Gonzalez Carmona
  "Philippe Coutinho Correia":"Coutinho", // Philippe Coutinho Correia
  "Philippe Coutinho":"Coutinho", // Philippe Coutinho
  "Pique Bernabeu":"Pique", // Pique Bernabeu
  "Quaresma Bernardo":"Quaresma", // Quaresma Bernardo
  "R. Funes Mori":"Funes Mori", // R. Funes Mori
  "R. Hernandez Cascante":"Rodri", // R. Hernandez Cascante
  "R. Kolo Muani":"Kolo Muani", // R. Kolo Muani
  "R. Santa Cruz":"Santa Cruz", // R. Santa Cruz
  "R. van Nistelrooij":"van Nistelrooy", // R. van Nistelrooij
  "Rafael A. Ferreira Silva":"Rafa", // Rafael A. Ferreira Silva
  "Rafael Alexandre Fernandes Ferreira da Silva":"Rafa", // Rafael Alexandre Fernandes Ferreira da Silva
  "Rafael van der Vaart":"van der Vaart", // Rafael van der Vaart
  "Ramiro Funes Mori":"Funes Mori", // Ramiro Funes Mori
  "Ramos Garcia":"Ramos", // Ramos Garcia
  "Randal Kolo Muani":"Kolo Muani", // Randal Kolo Muani
  "Raphael Dias Belloli":"Raphinha", // Raphael Dias Belloli
  "Raphinha":"Raphinha", // Raphinha
  "Raul Albiol Tortajada":"Albiol", // Raul Albiol Tortajada
  "Raya Martin":"Raya", // Raya Martin
  "Reinier Jesus Carvalho":"Reinier", // Reinier Jesus Carvalho
  "Reinildo Mandava":"Reinildo", // Reinildo Mandava
  "Resurreccion Merodio":"Koke", // Resurreccion Merodio
  "Rhyan Paradela De Souza Silva":"Rhyan", // Rhyan Paradela De Souza Silva
  "Ricardo Andrade Quaresma Bernardo":"Quaresma", // Ricardo Andrade Quaresma Bernardo
  "Rivaldo":"Rivaldo", // Rivaldo
  "Robert Kenedy Nunes do Nascimento":"Kenedy", // Robert Kenedy Nunes do Nascimento
  "Roberto Carlos da Silva Rocha":"R. Carlos", // Roberto Carlos da Silva Rocha
  "Roberto Carlos":"Roberto Carlos", // Roberto Carlos
  "Roberto Carnicer":"Roberto", // Roberto Carnicer
  "Roberto Fernandez Jaen":"Roberto Fernandez", // Roberto Fernandez Jaen
  "Roberto Firmino Barbosa de Oliveira":"Firmino", // Roberto Firmino Barbosa de Oliveira
  "Roberto Firmino":"Firmino", // Roberto Firmino
  "Robin Le Normand":"Le Normand", // Robin Le Normand
  "Robin van Persie":"van Persie", // Robin van Persie
  "Robinho":"Robinho", // Robinho
  "Rodri":"Rodri", // Rodri
  "Rodrigo De Paul":"De Paul", // Rodrigo De Paul
  "Rodrigo Hernandez Cascante":"Rodri", // Rodrigo Hernandez Cascante
  "Rodrigo Hernandez":"Rodri", // Rodrigo Hernandez
  "Rodrigo Javier De Paul":"De Paul", // Rodrigo Javier De Paul
  "Rodrigo Moreno Machado":"Rodrigo", // Rodrigo Moreno Machado
  "Rodrygo Goes":"Rodrygo", // Rodrygo Goes
  "Rodrygo Silva de Goes":"Rodrygo", // Rodrygo Silva de Goes
  "Rodrygo":"Rodrygo", // Rodrygo
  "Rogelio Funes Mori":"Funes Mori", // Rogelio Funes Mori
  "Roger Ibanez Da Silva":"Ibanez", // Roger Ibanez Da Silva
  "Roger Ibanez da Silva":"Ibanez", // Roger Ibanez da Silva
  "Romario":"Romario", // Romario
  "Ronaldinho":"Ronaldinho", // Ronaldinho
  "Ronaldo Luis Nazario de Lima":"Ronaldo", // Ronaldo Luis Nazario de Lima
  "Ronaldo Nazario":"Ronaldo", // Ronaldo Nazario
  "Ronaldo dos Santos Aveiro":"Ronaldo", // Ronaldo dos Santos Aveiro
  "Ronaldo":"Ronaldo", // Ronaldo
  "Roque Santa Cruz":"Santa Cruz", // Roque Santa Cruz
  "Ruben Santos Gato Alves Dias":"Dias", // Ruben Santos Gato Alves Dias
  "Ruben dos Santos Gato Alves Dias":"Dias", // Ruben dos Santos Gato Alves Dias
  "Ruiz Pena":"Ruiz", // Ruiz Pena
  "Ruud van Nistelrooij":"van Nistelrooy", // Ruud van Nistelrooij
  "Ruud van Nistelrooy":"van Nistelrooy", // Ruud van Nistelrooy
  "S. Busquets Burgos":"Busquets", // S. Busquets Burgos
  "S. Ramos Garcia":"Ramos", // S. Ramos Garcia
  "Sambi Lokonga":"Sambi Lokonga", // Sambi Lokonga
  "Samuel Castillejo Azuaga":"Castillejo", // Samuel Castillejo Azuaga
  "Saul Niguez Esclapez":"Saul", // Saul Niguez Esclapez
  "Saul Niguez":"Saul", // Saul Niguez
  "Savinho":"Savinho", // Savinho
  "Seo Min-Woo":"Seo", // Seo Min-Woo
  "Sergio Busquets Burgos":"Busquets", // Sergio Busquets Burgos
  "Sergio Busquets i Burgos":"Busquets", // Sergio Busquets i Burgos
  "Sergio Busquets":"Busquets", // Sergio Busquets
  "Sergio Lopez Galache":"Sergio Lopez", // Sergio Lopez Galache
  "Sergio Ramos Garcia":"Ramos", // Sergio Ramos Garcia
  "Sergio Ramos":"Ramos", // Sergio Ramos
  "Sergio Roberto Carnicer":"Roberto", // Sergio Roberto Carnicer
  "Silva Costa":"Costa", // Silva Costa
  "Silva Peres":"Peres", // Silva Peres
  "Simon Mendibil":"Simon", // Simon Mendibil
  "Son Heung Min":"Son", // Son Heung Min
  "Son Heung-Min":"Son", // Son Heung-Min
  "Son Heung-min":"Son", // Son Heung-min
  "Son Heungmin":"Son", // Son Heungmin
  "Sophie Te Brake":"Te Brake", // Sophie Te Brake
  "Souza Filho":"Miranda", // Souza Filho
  "Stefan de Vrij":"de Vrij", // Stefan de Vrij
  "Stephan El Shaarawy":"El Shaarawy", // Stephan El Shaarawy
  "Sun Jihai":"Sun", // Sun Jihai
  "Taison Barcellos Freda":"Taison", // Taison Barcellos Freda
  "Taison":"Taison", // Taison
  "Tal Ben Haim":"Ben Haim", // Tal Ben Haim
  "Terrence Jones Jr.":"Jones", // Terrence Jones Jr.
  "Thiago Alcantara do Nascimento":"Thiago", // Thiago Alcantara do Nascimento
  "Thiago Alcantara":"Thiago", // Thiago Alcantara
  "Thiago Emiliano da Silva":"Silva", // Thiago Emiliano da Silva
  "Toti Gomes":"Toti", // Toti Gomes
  "Tulio Eduardo Silva De Oliveira":"Tulio Eduardo", // Tulio Eduardo Silva De Oliveira
  "Unai Simon Mendibil":"Simon", // Unai Simon Mendibil
  "V. van Dijk":"van Dijk", // V. van Dijk
  "Victor Machin Perez":"Vitolo", // Victor Machin Perez
  "Vini Jr":"Vinicius", // Vini Jr
  "Vini Jr.":"Vinicius Jr.", // Vini Jr.
  "Vini Junior":"Vinicius", // Vini Junior
  "Vinicius Jose Paixao de Oliveira Junior":"Vinicius", // Vinicius Jose Paixao de Oliveira Junior
  "Vinicius Jose de Oliveira Junior":"Vinicius", // Vinicius Jose de Oliveira Junior
  "Vinicius Jr":"Vinicius", // Vinicius Jr
  "Vinicius Jr.":"Vinicius", // Vinicius Jr.
  "Vinicius Junior":"Vinicius Jr.", // Vinicius Junior
  "Vinicius Milani Bueno":"Vinicius Milani", // Vinicius Milani Bueno
  "Virgil Van Dijk":"van Dijk", // Virgil Van Dijk
  "Virgil van Dijk":"van Dijk", // Virgil van Dijk
  "Vitinha":"Vitinha", // Vitinha
  "Vitor Machado Ferreira":"Vitinha", // Vitor Machado Ferreira
  "W. Ben Yedder":"Ben Yedder", // W. Ben Yedder
  "Walter Leonel Milano":"Toro Milano", // Walter Leonel Milano
  "Wendell Nascimento Borges":"Wendell", // Wendell Nascimento Borges
  "Weslen Junior":"Weslen", // Weslen Junior
  "Willian Borges da Silva":"Willian", // Willian Borges da Silva
  "Willian":"Willian", // Willian
  "Wissam Ben Yedder":"Ben Yedder", // Wissam Ben Yedder
  "Wu Yongqiang":"Wu", // Wu Yongqiang
  "X. Hernandez Creus":"Xavi", // X. Hernandez Creus
  "Xabi Alonso Olano":"Alonso", // Xabi Alonso Olano
  "Xavi Hernandez Creus":"Xavi", // Xavi Hernandez Creus
  "Xavi Hernandez":"Xavi", // Xavi Hernandez
  "Xavi":"Xavi", // Xavi
  "Xavier Hernandez Creus":"Xavi", // Xavier Hernandez Creus
  "Ze Roberto":"Ze Roberto", // Ze Roberto
  "Lamine Yamal":"Lamine Yamal", // Lamine Yamal
  "Zinedine Zidane":"Zidane", // Zinedine Zidane
  "i Soler":"Fabregas", // i Soler
});
