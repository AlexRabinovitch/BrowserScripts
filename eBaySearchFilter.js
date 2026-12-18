// ==UserScript==
// @name         eBay search filter
// @namespace    https://tampermonkey.net/
// @version      0.1
// @description  Removes unwanted items
// @author       Alex Rabinovitch
// @match        https://www.ebay.com/sch/i.html*
// @match        https://www.ebay.de/sch/i.html*
// @match        https://www.ebay.co.uk/sch/i.html*
// @require      http://code.jquery.com/jquery-latest.js
// @require      https://gist.github.com/raw/2625891/waitForKeyElements.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

var _doFiltering = true;
var _searchID = "";
var _filters = new Object();

(function() {
    'use strict';

    try
    {
        fillFilters();

        checkURL();
    }
    catch(e)
    {
        console.log('eBay filter error: ' + e.message);
    }
})();

new MutationObserver(function(mutations)
{
    //console.log('Mutations detected: ' + mutations.length);

    var filter = getFilter(this);

    for (var i = 0; i < mutations.length; i++)
    {
        var mutationAddedNodes = mutations[i].addedNodes;
        for (var j = 0; j < mutationAddedNodes.length; j++)
        {
            var node = mutationAddedNodes[j];
            if (node.tagName && node.tagName.toUpperCase() == "LI" && node.classList && (node.classList.contains("s-item") || node.classList.contains("su-card-container") || node.classList.contains("s-card--horizontal") || node.classList.contains("su-grid__item") || node.classList.contains("su-item-card")))
            {
                console.log('Node found');
                processNode(node, filter);
            }
        }
    }

}).observe(document, {childList: true, subtree: true});

document.onreadystatechange = () =>
{
    if (document.readyState === 'complete')
    {
        console.log('Document ready');

        var filter = getFilter(this);

        if(filter == null)
            return;

        var nodes = document.querySelectorAll('li.s-item.s-item__pl-on-bottom, li.su-card-container.su-card-container--horizontal, li.s-card.s-card--horizontal, li.su-grid__item, li.su-item-card.s-item-card.su-item-card--pagination-below');

        console.log('Nodes found: ' + nodes.length);

        for(var i = 0; i < nodes.length; i++)
        {
            processNode(nodes[i], filter);
        }
    }
};

function getFilter(observer)
{
    if(!_doFiltering)
    {
        if(observer)
        {
            try
            {
                observer.disconnect();
            }
            catch
            {}
        }
        return null;
    }
    if(_searchID == "")
    {
        console.log('No recognized search ID.');
        return null;
    }

    var filter = _filters[_searchID];

    if(filter == null)
    {
        console.log('No filter defined for search ID.');
        return null;
    }

    return filter;
}

function processNode(node, filter)
{
    //var titles = node.querySelectorAll('div.s-item__title, span.su-styled-text.primary.default');
    var titles = node.querySelectorAll('span.su-styled-text.default.clamped');
    //var titles = node.querySelectorAll('span.su-styled-text.primary.default');
    var title = '';

    if(titles && titles.length > 0)
    {
        title = titles[0].textContent;//innerText;
        if(title.toUpperCase().startsWith('NEW LISTING'))
        {
            title = title.substring(11);
        }
        if(title.toUpperCase().startsWith('SHOP ON EBAY'))
        {
            return;
        }
        console.log('Title found: ' + title);

        if(processMustTerms(filter, node, title))
        {
            return;
        }

        if(processExcludeTerms(filter, node, title))
        {
            return;
        }

        if(processComplexTerms(filter, node, title))
        {
            return;
        }

        if(processSellers(filter, node))
        {
            return;
        }

        if(processCountries(filter, node))
        {
            return;
        }

        if(processItemIDs(filter, node))
        {
            return;
        }
    }
}

function processMustTerms(filter, node, title)
{
    if(filter.mustTerms)
    {
        var regex = new RegExp("^((?!" + filter.mustTerms.join("|") + ").)*$", "i");
        //console.log('Regex: ' + regex);

        return processItem(node, title, regex, 'Title');
    }
    return false;
}

function processExcludeTerms(filter, node, title)
{
    if(filter.excludeTerms)
    {
        var regex = new RegExp(filter.excludeTerms.join("|"), "i");
        return processItem(node, title, regex, 'Title');
    }
    return false;
}

function processComplexTerms(filter, node, title)
{
    if(filter.complexTerms)
    {
        var regex;
        for(var i = 0; i < filter.complexTerms.length; i++)
        {
            regex = new RegExp(filter.complexTerms[i], "i");
            if(processItem(node, title, regex, 'Title'))
            {
                return true;
            }
        }
    }
    return false;
}

function processSellers(filter, node)
{
    return processNonTitleItems(filter.excludeSellers, node, 'span.su-styled-text.primary.large, span.su-styled-text.default', 'Seller');
}

function processCountries(filter, node)
{
    return processNonTitleItems(filter.excludeCountries, node, 'span.su-styled-text.secondary.large', 'Country');
}

function processItemIDs(filter, node)
{
    return processNonTitleItems(filter.excludeItemIDs, node, 'span.su-styled-text.secondary.large', 'ItemID');
}

function processNonTitleItems(itemFilter, node, selector, itemName)
{
    if(itemFilter)
    {
        var items = node.querySelectorAll(selector);
        //console.log(itemName + 's found: ' + items.length);

        var item = '';
        if(items && items.length > 0)
        {
            var regex = new RegExp(itemFilter.join("|"), "i");

            for(var i = 0; i < items.length; i++)
            {
                item = items[i].innerText;
                //console.log('Processing ' + itemName + ': ' + item);
                var res = processItem(node, item, regex, itemName);
                if(res)
                {
                    return true;
                }
            }
        }
    }
    return false;
}

function processItem(node, item, regex, itemName)
{
    if(regex.test(item))
    {
        console.log(itemName + ' match found: ' + item);
        node.remove();
        return true;
    }
    //console.log(itemName + ' no match found: ' + item);
    return false;
}

function fillFilters()
{
    console.log('Filling filters...');

    var inch456 = ['\\b(6|six)(.?½| 1/4| 1/2| 3/4)?.?("|”|\'\'|inch)',
                   '\\b(5|five)(.?½| 1/4| 1/2| 3/4)?.?("|”|\'\'|inch)',
                   '\\b(4|four)(.?½| 1/4| 1/2| 3/4)?.?("|”|\'\'|inch)',
                   '(15|14|13|12|11)(\.5)?.?cm'
                   /*
                   '\\b6.?"', '6”', "6''", '6.?inch', 'six inch',
                        '5.?"', '5”', "5''", '5.?inch', 'five inch',
                        '5 1/2.?"', '5 1/2”', "5 1/2''", '5 1/2.?inch', 'five 1/2 inch',
                        '\\b4.?"', '\\b4”', "4''", '4.?inch', 'four inch',
                        '4 1/2.?"', '4 1/2”', "4 1/2''", '4 1/2.?inch', 'four 1/2 inch'*/
                        ];

    // !!! The below contains a supa dupa advanced regex to exclude small sizes ending with 1/4 or 3/4
    var inch456Exclude = ['crescent', 'payton', 'duck', 'bend', 'Squishmallow', 'drum', '\\bpee', '(doctor|dr) who', 'rescue', 'dime novel', 'taxi', 'leather', 'lanard', '\\bnba\\b', 'bandai', 'motorhead', 'Squeaker', 'zombie', 'Julius Jones', 'plastoy', 'pickles', '\\barco\\b', 'grandex', 'vampire', 'Geronimo', '\\bDC\\b', 'mirror', 'bebo(b|p)', 'space', '\\bryan.*world', 'noodle', 'steel', 'Marvel', 'rhino', 'sticker', 'Indian Jones', 'Diwali', 'ajuny', 'galaxy', '(1|2)\.(5|75)(”|"|\'\'| inch)', '(\\D|1|2)( |-)(1|3)/4("|”)', '1:12', '1/12', '12.5"', '28mm', '1/144'];

    var commonExcludedSellers = ['gtohall', 'bhall0415', ' alamo3636', 'laparkamania', 'softball-1baseball-2', 'jonsmemorabiliamart64', 'picker_picker', 'oldfartcollections', 'annfrei_12', 'luckynickels', 'griff2299', 'sstoys2', 'kvik_567', 'mirthunder', 'brcli_25', 'kerrlindle0', 'crash29', 'janerose2014', 'softviking', 'tbt', 'davenportpm1', 'leopardlover48', 'www.telecoin.bizland.com', 'infernal_devices', '2rosesathome', 'j_byers_24', 'the\\*village\\*idiot', 'vintagestg', 'littletoymaker', 'realbricks', 'goatsonparade17023', 'alysunwonderland', 'tin-toyman', 'jhsmith400', 'cumberlandborn', 'mediawavepress', 'medienvertriebundverlag', 'hustlebustleandrustle'];
    var commonExcludedTerms = ['(Jo(h)?nny|Johhny|Johnty|Johnney|Johnnie|Jane|Jamie|Jimmy|Josie|Jay|Janice).?West', 'Sam Cobra', 'Best of (the )?West', 'BOTW', 'Ready Gang', 'movable', 'Legends of (the )?West', 'cherokee', 'Be[bp]op', 'cap.?gun', '\\bw(ind)?.?up\\b', 'ring.?hand', 'pin.?ball', 'jigsaw', 'puzzle', 'Barclay', 'Manoil', 'pl?ay.?mobil', 'play.?skool', 'play.?people', 'Lincoln.*?log', 'friction', 'ajax', '\\bdolls?\\b', 'ram.?p.?walk', 'Bravo', '\\bH(O|0)\\b', 'HO scale', 'Hasbro', '\\bmarble(s)?\\b', 'swirl', 'jabo', 'celluloid', 'harmonica', 'plush', 'navwar', 'giant brand', 'Tonka', 'POST.?CARD', 'swoppet?d?', 'swivel', 'moo mesa', 'marchon', 'little.?people', 'gbpv', 'Popeye', 'Fisc?her.?Price', 'Bonanza', 'clock.?work', '\\bpull.?toy\\b', '\\btin.?plate\\b', 'critter', 'Pullman', 'puppet', 'Mickey Mouse', 'G(\\.)?I(\\.)?.?Joe', 'playschool', 'stuffed', 'motor(cycle|bike)', 'bendable', 'costume', 'hot.?wheels', '\\bLOTR\\b', 'poseable', 'composite', 'composition', '\\bking.?(&)?(and)?.?country\\b', 'John Jenkins', 'Mortal Kombat', 'star.?wars', 'playmate', 'Gabriel', '^(?=.*\\btin\\b)(?=.*litho).*$', 'kinder surprise', 'burger king', 'haribo', 'TMNT', 'ghost', 'teenage mutant ninja turtle', 'toy story', 'matchbox', 'troll', '\\b(glass|cup|mug)', 'jumbo chunky', 'master?.box', 'mine.?craft', 'lincoln logs', 'jenkins', 'chess', 'Japan', 'coloring book', '3d.?print', 'sesame', 'ride.?on', 'sand pail', 'cake topper', 'Jean H(ö|o|oe)fler'];
    var commonIrrelevantSizes = ['1(/|:)(48|72|76|87)', '(15|20|25|28|30|32|35|40).?mm', '\\b1"', '1 5/8', '(7.5|8|9|10|12|13)(”|"| inch)', '1/6', '1:6', '12.?in'];

    var marxExcludedTerms = ['fortune', 'sleeping beauty', '\\bnot? Marx\\b', 'Marx-U', 'marx style', 'Marx.?\\?', 'marx( toys)? \\(\\?\\)', 'good with marx', 'replicants', 'MPC', 'tim.?mee', 'Linemar', 'Karl Marx', 'Marx, Karl', 'Engels', 'Spencer', 'Barzso', 'Schaffner', 'Richard Marx', 'Marx brothers', 'Maddox', 'Garret', 'rides again', 'Marx similar', 'Herbert', 'Thunderbolt','^(?=.*(?:\\btin\\b))(?!.*(?:rin.*tin.*tin))', '10\'\'', '9"', '12"'];
    var marxExcludedSellers = ['amawill-3200', 'supersmileygerry', 'lewiq', ' 2010waltb', 'avalerina', 'chrislach1', 'zuber', 'diets-r-us', 'iamthepumpkinking', 'winston49120', 'classic_plastick', 'pezdudewelch', 'bea_4_99'];

    var excludeSellersHorsesSaddles = ['apeman28', 'recordsiam7', 'rugbychick12', 'gypwop', 'kandeekane13', '12"'];
    var excludeTermssHorsesSaddles = ['Pa?o?ncho', 'Marvel', 'Valou?r', 'joint', 'articulated', 'Valiant', 'Breyer', 'lone ranger', '9 inch', '13"', '13 inch', '13.5"'];
    var excludeTermsElastolin = ['\\bgerman(s)?\\b', 'Prussian', 'wehrmacht', 'Luftwaffe', 'Preu(ß|ss)', 'soldat allemand', 'ähnlich Elastolin', 'auch zu Elastolin', 'elastolin compatible', 'elastolin\\?', '(suitable|matching|fits|compatible) (for|to|type|wie|with) Elastolin', '\\bno Elastolin', 'w\\/Elastolin', 'not elastolin', 'non elastolin', '\\b(zu|for|to) Elastolin', '^elastolin$', 'bundeswehr', 'Musikkorps', 'musiker', 'Musikkapelle', 'musician', 'waffen', '\\bSS\\b', '\\bScott', '\\bnazi\\b', 'general', 'field marshal', 'lansquenet', 'landsknecht', 'cannon', 'howitzer', '\\bwwi', 'Feuerlöschboot', 'fusser'];
  	var excludeCardsRelated = ['digimon', 'benalish', 'wanderbrine', 'TCG', 'vtes', 'Bofuri', 'midnight hunt', 'Weiss Schwarz', 'rathi', 'yu.?gi.?oh', 'mirkwood', 'alena', 'gavony', 'avenant', 'strawberry', 'dauthi', 'Bloomburrow', 'mouse', 'geist', 'Ballynock', 'Dominaria'];

    var commonExcludeCountries = ['China'];

    var filter = new Object();
    filter.searchName = "1"; // 4, 5, 6 inch cowboys and indians
    filter.mustTerms = inch456;
    filter.excludeTerms = ['Chap Mei', 'giraffe', 'clicker', 'donald', 'baby', 'boot', 'subway', 'disney', 'GI Joe', 'my little pony', 'menko', 'cowboy hat', 'Logan', 'Orton', 'Chip Mei', 'Totsy', 'rocking', 'slug', 'NFL', 'Owens', 'chess', 'Posable', 'elephant', 'blanket', 'pocahontas', 'Wolverine', 'McFarlane', 'Skyforce', 'Prescott', 'penguin', 'potato', 'paper mache', 'photo'];
    filter.excludeTerms = filter.excludeTerms.concat(inch456Exclude);
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeSellers = ['jodaug_11', 'cccric-23', 'lostandfoundtreasure', 'nlt3'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
//    filter.excludeItemIDs = [154246251005];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "2"; // 4, 5, 6 inch indians
    filter.mustTerms = inch456;
    filter.excludeTerms = ['billboard', 'Micro Stars', 'Schleich', 'marchon', 'board game', 'elephant', 'posable'];
    filter.excludeTerms = filter.excludeTerms.concat(inch456Exclude);
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeSellers = ['jodaug_11'];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "3"; // mounted cowboys and indians
    filter.excludeTerms = ['Tradition', 'Trophy Miniatures', 'Traditional Models', 'nursery', 'wooden', 'halloween', 'mvp', 'Barclay', 'Manoil', 'Geobra', 'outfit', 'Safari', 'Schleich', 'paddle', 'elephant', 'token', 'Indian army', 'Woody', 'jacket', 'drum', 'child', 'lionel', 'horseshoe', 'folk art', 'mutiny', 'holster', 'board game', '\\btin\\b', 'Star Ace', 'Hopalong', 'country', 'Atkins', 'Bravestar', 'flock', 'legends', 'stencil', 'ducky', 'Peppa pig', 'cowboy hat', 'cowboy boot', 'domino', 'mechanical', 'card', 'yo.?yo', 'W Britain', 'britain\'?s?', 'purse', 'wallet', 'Roll Call', 'velvet', 'blind', 'clip.*?clop', 'stick', 'space', 'Hoefler', 'buckle', 'scarf', 'ponywars', 'frogz', 'roadrider', 'schylling', 'chap mei', 'giant', 'boot hill', 'GMT', 'forged', 'First Legion', 'handcraft', 'canteen', 'Kingcast', 'Frontline Figures', 'douglas', 'sikh', 'minifig', '\\bthreeA|3A\\b', '\\braj\\b', 'beanbag', 'gabriel', 'new.?ray', 'road.?rider', 'cuddle', 'marionette', 'christma', 'littlest', 'tick.?tock', 'rocking', 'farm world', 'monster', 'pendulum', 'weeble', 'michel', 'duck', 'ganz', 'inflatable', 'bucking bulls', 'Rudolph', 'Merten', 'resin', 'ro(bo)?blox', '\\bmtb\\b', 'keystone', '\\belmo', 'delhi', 'durbar', 'Skinner', 'Bengal', 'lancer', 'clothes', 'bouncy', 'curtains', 'lancer', '\\b(4|8|16|21).?pcs\\b', 'Judy Larson', 'skull', 'unimax', 'krolyn', 'RCOMG', 'girls', 'micro', 'pillow', 'nosco', '\\bPapo\\b', '\\bMOJO\\b', 'gripping', 'roper', 'Springfield', 'windshield', 'camel', 'ice.?cream', '48 pcs', 'sheet set', 'Cowboys and Indians Figure Playset Toy Native'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeSellers = ['denyakim', 'ourfinds', 'northstate', 'labellesassy', 'happinessfund', 'grg.store', 'yannis1960grvtg', 'mercator_trading', 'rustybargainwarehouse', 'everyday_nest', 'mee_1767', 'kavcha_54', 'babasehgal', 'smartpickhub', 'allenwoodtrading', 'marketonsell', 'marketkoko', 'yukngai', 'bestfrance', 'sunset_5588', 'pestew_0', 'jawgerz', 's0s0583-49', 'chil-9131', 'umaikha-85', 'rambekt_0', 'dgpass73', 'quiberk_0', 'sd_wholesale_usa'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeCountries = commonExcludeCountries;
    filter.complexTerms = [];
    filter.complexTerms.push(buildComplexTermsFilter(['payton', 'ajax', 'mpc', '\\brel\\b', 'bergen', 'beton', 'tim.?mee'], ['marx']));
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "4"; // frontiersmen
    filter.excludeTerms = ['\\breel', 'Bushido', 'Action.?Man', 'Action.?Team', '\\blead\\b', 'coin', 'Glass', 'teddy.?bear', 'penguin', 'Corvus', 'Loggers', 'Wargame', 'board', 'Malifaux', 'Ninja', 'Time', 'Bombshell', '\bdnd\b', 'ad&d', 'warhammer', 'Bachmann', 'Citadel', 'Skylander', 'Dakin', 'Pok(é|e)mon', 'speed', 'lost world', 'pillow', 'wyrd', 'wallet', 'gloves', 'Mordenkainen', 'Mandalorian', 'duluth', 'demigod', 'resin', 'Monsters', 'hell.?dorado', 'baseball', 'belt', 'badge', 'paw patrol', 'ruby', 'gator', 'Buddy.?L', 'alien', 'Artisan', 'Bushiroad', 'Greyjoy', 'pocket knife', 'storm.?trooper', '\\bgame\\b', 'hand.?made', '\\bdnd\\b', 'robot', 'outfit', 'Figma', 'truck', '\\bhat\\b', 'Jurassic', 'dragon trapper', 'nendoroid', 'dbd', 'bear', '\\bdecal(s)?\\b', 'locomotive', 'gnome', 'dirt.?trapper', 'privateer', 'MaxMini', 'gnarl', 'rpg', 'croak', 'soul.?trapper', 'frostgrave', 'dungeons', 'dead( )?by( )?daylight', 'timpo', 'helmet', 'flyer', 'freefolk', 'battalion', 'Kenner', 'Bachman', 'Goofy', 'Lilo.*Stitch', 'lone ranger', 'kentucky long .*rifle', 'icewind', 'beanie', 'trapper wolf', '\\bPSL\\b', 'fallout', 'wizkids', 'demon', 'grim.?guard', 'gnoblar', 'homeworlds', '\\bcase\\b', 'clever'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeTerms = filter.excludeTerms.concat(excludeCardsRelated);
    filter.excludeItemIDs = [184583432373, 124617729318];
    filter.excludeSellers = ['gotakola', 'dayspringdays', 'rpols6', 'unlimited_hk_llc', 'justkidsnostalgia', 'rinnys_boutique', 'scarlettosnow', 'koolman44', 'the-kojima-japaneseshop', 'dollyscards', 'dressupgirl', 'anita.colem', 'dungeonartifacts', 'semperfifirearms', 'amiel_store10', 'semperfi_fishing', 'semperfioutdoor', 'shopdlp'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "5"; // Marx knights
    filter.excludeTerms = ['Gordon', 'Stuart', 'prince Charles', 'Valour', 'moveable', 'diedhoff', 'MPC', '\\bMego\\b', 'armou?red horse', '30cm'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeSellers = ['owllady77', 'ereggen_0', 'tebur-8', 'jjjjacjon', 'ggminhai', 'ralph316100'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    filter.excludeItemIDs = [154243504848, 284118371844, 174573235948];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "7"; // Marx cowboys
    filter.excludeTerms = ['crazy', 'target', 'Buck Rogers', 'lledo', 'cap gun', 'linemar', 'gijoe', 'reamsa', 'jecsan', 'ride.on', 'johnnie'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeSellers = ['jerseycameron', 'hapeste_0'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "8"; // Atlantic //atlantic (cowboy,cowboys,outlaw,outlaws,sheriff,sheriffs,west,1214,"1/32") -(soldatini,soldiers,lionel,gulliver,airfix,chess,hasbro,"no atlantic",nardi,german,air,ww,resin,replica,mussolini,forma,3d,wwii,alpine,1/72,ho,h0,"id-8") -(alpino,aviazione,carabiniere,carabinieri,sbarco,fante,marinai,russi) // worldwide // lellina9692010,dracula-brad,andre17,marketoy,collect-world-sarl,lellina9692010,dracula-brad,andre17,marketoy,collect-world-sarl,leonveck,cianciconedue
    filter.excludeTerms = ['Atlantic Scheme', 'Boeing', 'bombardier', 'carabinieri', 'paratroop', '\\bair.?(force|craft)', 'bersaglieri', 'vespa', 'jeep', 'battalion', 'rocket', 'missile', 'cannon', 'frog', 'truck', 'marine', 'patrol', 'troop', 'sailor', 'lenin', 'fusilier', 'modern', 'infantry', 'military', 'marina', 'aviator', 'decal', '\\bair\\b', '\\bcar(s)?\\b', '\\b1(0|1|5)\\d{2}\\b', '\\b11\\d{3}\\b', '\\b20(0|1|2)\\d{1}\\b'];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "9"; // Auburn //worldwide auburn (cowboy,cowboys,indian,indians,frontiersman,frontiersmen,frontier,pioneer,pioneers,horse,horses) -("western models",shoe,shoes,horseshoe,police,farm,"rubber axe","id-9")
    filter.excludeTerms = ['Kusan', 'hammer', 'motorcycle', 'hatchet'];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "10"; // Elastolin
    filter.excludeTerms = ['ground', 'composée', 'composit','compo', '\\bmasse?\\b', 'massesoldat', 'masse.?figur', '\\bpaste\\b', '\\bpasta\\b', 'british', 'French', '7th', 'Civil war', 'Zusammensetzung', 'Clairet', 'massebäume', 'elfer raus', 'turk', 'ww1', 'revolution', 'pre war', 'Africa', '1930s', '\\b1940\\b', 'trooper', '\\bband\\b', 'janestkzi', 'railway', 'reamsa', 'jecsan', '\\bfaro\\b', 'animal', 'giraffe', 'mercenary?(ies)?', 'doughboy', '\\bdeer', '\\bboa\\b', 'tiger', '\\blion', '\\bzoo\\b', '\\bbear\\b', 'monkey', 'ostrich', 'rhino', 'wolf', 'panther', 'zebra', 'prewar', 'Steckfigur', 'connector', 'socket', 'regiment', 'grenadier', 'lafredo', 'M[aä]rklin', '\\blead\\b', 'ADVERTISING Brands', 'diedhoff', 'quiralu', 'blechräder', 'air france', 'advertising', 'plug', 'nativity', 'ww2', 'wwii', 'Weltkrieg', 'world war', 'mussolini', 'militaria', '\\bWK\\b', 'Kellermann', 'Gama', 'sailor', 'kriegsmarine', '\\btin\\b', '\\btipp?co', 'goering', 'german politician', 'Jean H(ö|o)fler', 'mailman', '\\b19[01234]\\d', '44\\d{2}', '4\\d{4}', '\\b549(3|4)\\d{1}', '\\b1(4|6)\\d{3}', '\\b541\\d{2}', '\\b780\\d{1}\\b', '\\b73(3|4|5)\\d{1}\\b', '\\b5(6|7|8)\\d{3}', '5.6cm', '1\\:72', 'CM 4', '\\b1 5\\/8', '\\b1 3\\/4', '1/50', '1.5 Inch', '46.?mm', '38.?mm', '19.?mm', '10.5.?cm'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(excludeTermsElastolin);
    filter.excludeSellers = ['ship0v', 'frichmuthboy', 'el-siluro', 'jskins72', 'oz75', 'brams741', 'dancas3012', 'michaelkinhart', 'karoly558', 'lobster75459', ' fb78', 'vintage_villages', 'petitssoldatsmania', 'sopilo', 'antik_kro', 'fraley35', 'dimitris_21'];
    filter.complexTerms = [];
    filter.complexTerms.push(buildComplexTermsFilter(['soldier', 'soldiers', 'soldat', 'military'], ['Norman', 'Roman', 'cowboy', 'indian', 'native', 'medieval', 'middle', 'castle', 'knight', 'ritter', 'Karl May', 'catapult', 'viking', 'gaul', 'toy']));
    filter.complexTerms.push(buildComplexTermsFilter(['officer'], ['Roman']));
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "11"; // Empire //worldwide //empire (indian,indians,pioneer,pioneers,frontiersmen,frontiersman,1776,frontier) -(magazine,puzzle,rpg,star,citadel,chess,army,hachette,lead,king,north,25mm) -(geronimo,defiance,command,metal,carolina,sikh,15mm,"id-11")
    filter.excludeTerms = ['Hachette-marshals', 'Spirit of the Empire', 'Sons of the Empire', 'redcoat', 'empire state', 'Sons of Empire', 'Warhammer', 'fire (dept )?chief', 'Roman empire', 'end of empire', 'british'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeSellers = ['oraff_tm', 'libro_di_faccia'];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "12"; // Ideal knights // ideal (knight,knights) -(slot,batman,galahad,ingrid,"star team",darkness,tcr,trap,cutoff,"id-12")
    filter.excludeTerms = ['ideal stocking', '\\bmetal\\b','ideal for','ideal 4', 'ideal.*gift', 'board game', 'knight rider', '1/62'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeSellers = ['tomson162'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "13"; // Ideal pirates
    filter.excludeTerms = ['ideal stocking', 'ideal to match', 'Giggle'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "17"; // Marx wagon, buckboard, stagecoach
    filter.excludeTerms = ['pistol', 'dairy', 'Bonnie-Bilt', 'derringer', 'steamer', 'oo gauge', '\\bcar\\b', 'truck', 'caboose', 'tender', 'pressed steel', 'hot rod', 'tractor', 'comet', 'rapid express'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeSellers = ['fyrtoyboy', 'ceosis', 'fabboss7'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "18"; // Marx frontiersmen
    filter.excludeTerms = ['action', 'classic recasts', 'ride.on', '2060'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeSellers = ['jeremybradshaw', 'mikes-6216', 'gitteriveramsn.com', 'mikeytoyz'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "19"; // Marx horses
    filter.excludeTerms = ['Hartland', '\\btin\\b', '\\bcart\\b', 'action', 'noble', 'moving', 'Gordon', 'MCML', 'gold knight', 'Big Jim', 'General Custer', 'Odin', 'Geronimo', 'viking', 'ride.on', 'pony tail', 'iron horse', 'comanche', 'Destiny', 'palomino', 'pinto', 'cloud', 'railroad', 'rocking', 'MCMXV'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeTerms = filter.excludeTerms.concat(excludeTermssHorsesSaddles);
    filter.excludeSellers = ['northcedarsigns', 'tebur-8', 'gofigure66', 'woolrite', 'cruiser50', 'jeremiahmaxwell', 'c_beaudin', 'mikglava-0', 'd.c.silver', 'jjjjacjon', 'appanu60', 'spud8mh', 'martha66-2013', 'kong1', 'hmcunnin_123'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(excludeSellersHorsesSaddles);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    filter.excludeItemIDs = [313345880648, 114578590860, 114578576422, 402611037446, 402611035819, 114578572400, 114578570195, 324423429624];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "20"; // Marx Indians
    filter.excludeTerms = ['\\bcar\\b', 'target', 'skate', 'Big Jim', 'Wildflower', 'police', 'whirling', 'Brave Eagle', 'fire (dept )?chief', 'lone ranger'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeSellers = ['diniowa', 'chiefdocice', 'sixthstreetsales', 'tedpoley1', 'cjc1'];
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeItemIDs = [174564762027, 284120067282, 184586469330, 154251838443, 402614585946, 224407617478, 224407616782, 384071950587];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "22"; // Marx pirates // worldwide // marx (pirate,pirates) -("ramp walker","johnny west","id-22")
    filter.excludeTerms = ['sailor queen', 'Goldberg', 'American fighter'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeSellers = ['robze_5', 'kayleyrose5', 'takeyouyard', 'vlauro', 'shortyrama', 'naftamost', 'ginapeet'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    filter.excludeItemIDs = [284128517199, 174573235948];
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "23"; // Marx saddles
    filter.excludeTerms = ['Custer', 'MCMLXVI', 'howdah', '\\bReinhard?t?\\b', 'reinhold', '\\blaig\\b', 'patent'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(excludeTermssHorsesSaddles);
    filter.excludeTerms = filter.excludeTerms.concat(commonIrrelevantSizes);
    filter.excludeItemIDs = [114578590860, 114578577961, 114578576422, 402611037446, 402611035819, 114578572400];
    filter.excludeSellers = ['clczzi', 'kris6834', 'beachspiritcha', 'chf897', 'the-ad-store', 'asianstamp'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(excludeSellersHorsesSaddles);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "24"; // Marx vikings // worldwide // marx (viking,vikings) -(odin,sir,"johnny west","karl marx",cxr,"1/6","12"") -(brave,"erik the viking","eric the viking","id-24"))
    filter.excludeTerms = ['nodding', 'diedhoff', 'Erik', '11 1/4'];
    filter.excludeTerms = filter.excludeTerms.concat(commonExcludedTerms);
    filter.excludeTerms = filter.excludeTerms.concat(marxExcludedTerms);
    filter.excludeItemIDs = [154243504848, 174555319224, 313307344713, 274580309520];
    filter.excludeSellers = ['stanlhardi', 'snookiell-9', 'americantoycollector'];
    filter.excludeSellers = filter.excludeSellers.concat(commonExcludedSellers);
    filter.excludeSellers = filter.excludeSellers.concat(marxExcludedSellers);
    _filters[filter.searchName] = filter;

    filter = new Object();
    filter.searchName = "25"; // Preiser
    filter.excludeTerms = ['\\b4\\d{4}','10\\d{3}', '\\b5(6|7|8)\\d{3}', '\\b523\\d{2}', '\\b541\\d{2}', '\\b(\\d{1})?30\\d{2}\\b', '\\b5(3|4)\\d{2}\\b', '\\b5475\\d{1}\\b', '\\b73(5|6|8)\\d{1}\\b', '\\b780\\d{1}\\b', '\\b3(7|8|9)\\d{2}\\b', '\\b5(7|8|9)\\d{2}\\b', '\\b67\\d{2}\\b', '\\b73(3|4|5)\\d{1}\\b', '\\bGerman\\b', 'bburago', '^Starlux', 'Feuerwehrmänner', 'les animaux', 'le monde civil', 'creche *de *noel', 'civil world', 'modern army', 'infanterie', 'regiment', 'tedesco', 'Deutscher', 'Master Box', 'grenadiere', '45mm'];
    filter.excludeTerms = filter.excludeTerms.concat(excludeTermsElastolin);
    filter.complexTerms = [];
    filter.complexTerms.push(buildComplexTermsFilter(['soldier', 'soldat'], ['Norman', 'Roman', 'cowboy', 'indian', 'native', 'medieval', 'middle', 'castle', 'knight', 'ritter', 'Karl May', 'catapult', 'viking', 'gaul', 'romain', 'chevalier', 'toy', 'Spielzeug']));
    //filter.complexTerms.push(buildComplexTermsFilter(['soldat'], ['Norman', 'Roman', 'cowboy', 'indian', 'native', 'medieval', 'middle', 'castle', 'knight', 'ritter', 'Karl May', 'catapult', 'viking', 'gaul', 'romain', 'chevalier', 'toy', 'Spielzeug']));
    _filters[filter.searchName] = filter;

    // Mounted cowboys and indians // worldwide // (cowboy,cowboys,indian,indians) (mounted,rider,riding,riders,horseback,horse,horses) -(britains,timpo,playmobil,fisher,lego,hartland,johnny) -(lead,tin,metal,cast,plush,japan,statue,id3)
    // Frontiersmen // worldwide // (frontiersman,frontiersmen,trapper,trappers) -(mtg,magic,lodge,hat,matchbox,d&d,plush,jurassic,foil,playmobil,star wars,lego,mirkwood,keeper,prufinesse,metal,tmnt,song,daylight) -(,folk,troll,flyer,wheels,warhammer,mattel,tonka,id4) // nobleknightgames
    // Marx Robin Hood // worldwide // (marx) ("richard greene","richard green","robin hood") -(groucho,"wind up","local theater",playpeople,"johnny west") // strau_sean,obsessed-records-us,artifact37
    // Marx knights // worldwide // (marx,goldmarx,plastimarx) (prince,valiant,knight,knights) -(odin,sir,noble,armor,armour,charming,playpeople) -(erik,"johnny west","best of the west","blue knight",timpo,crescent,"1:6",12,"id-5")
    // Marx frontiersmen // worldwide // marx (frontiersmen,frontiersman,pioneer,pioneers,trapper,trappers,boonesboro,boonesborough,crockett) -(cxr,"johnny west","john west",express,"id-18") // alamo3636,echofive5,burkett,mutato2,littletoymaker,ket0,gtohall,videospielladen
    // Marx horses // worldwide // marx (horse,horses,pony,ponies,ox,oxen) -("johnny west","best of the west","1/6",sir,gabriel,marvel,victor,valor,thundercolt,thunderbolt,armor,"id-19") // abcdvdvideo,primetimepics,mrpoisonfrog,fairmont_ss,uslui_x10v26y,disanddatca,lampwick3,grapeview-2007,redrn,the-tarot-studio
    // Marx zorro // worldwide //marx (zorro) -(johnny,apollo,marvel,dc,gabriel,bootleg,miniatures,"no marx",7",1/6)
    // Britains swoppet knights // worldwide //(britains,britain's) (swoppet,swoppets,rose,roses,15th,1450,1451,1452,1453) (knight,knights) -(lead,timpo)
    // DZI knights // worldwide // (soviet,ussr,dzi,dfi,donetsk) (knight,knights) -(chess,metal,tin,su,mig,1/72)
    // Elastolin stagecoach // worldwide // elastolin (postkutsche,kutsche,stage,stagecoach) -(lineol,masse,kübel,flachwagen,personenwagen,jeep,tipp,krupp,wk,1935,1938,4cm)
    // Rusty Kern books based on Playset Magazine // worldwide // (marx) (kern) -(karl,bruno) // ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,rarewaves-europe,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,rarewaves-europe,rarewaves,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,rarewaves-europe,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,ihaveitusa,ihaveit_music,ihaveitusa,ihaveit_music,rarewaves-usa,rarewaves-europe,rarewaves,rarewaves-ca,newlyolder
    // Dulcop knights // worldwide // dulcop (knight,knights,cavaliere,cavalieri,crusade,crusades,crociate,medieval,medievali) -(supercharly) // maryjack2012,franinca1
    // Gunsmoke // worldwide // marx (gunsmoke,matt,dillon,doc,kitty,chester) -(president,presidents,"chester arthur",linemar,"johnny west",kat,mug,gould,locomotive,"wind-up",cat,"ready gang",disneykins,major,flintstones,"matt mason",cabin,flintstone,holiday,holliday,wannatoy,roberts,compatible,airport,dale,"ramp walker",1/6) // anh60,upstate-auctions,cityscape-artifacts,littletoymaker,joholle-5,magbre30,running-down-a-deal,gtohall,anh60,upstate-auctions,cityscape-artifacts,littletoymaker,joholle-5,magbre30,running-down-a-deal,gtohall,starline2000,tullorderpickers

    console.log('Done filling filters.');
}

function buildComplexTermsFilter(exclude, exceptions)
{
    return "^(?=.*(?:" + exclude.join("|") + "))(?!.*(?:" + exceptions.join("|") + "))";
}

function checkURL()
{
    console.log('Checking URL...');
    var url = window.location.href;
    console.log('Page URL: ' + url);
    var regexp = new RegExp(/id(-)?\d+/, "i");
    var res = regexp.exec(url);
    if(!res)
    {
        console.log('Page URL does not contain filter id.');
        _doFiltering = false;
    }
    else
    {
        _searchID = res[0].replace(/%22/g, "").replace("id", "").replace("-", "");
        console.log('Search id: ' + _searchID);
        _doFiltering = true;
    }
}
