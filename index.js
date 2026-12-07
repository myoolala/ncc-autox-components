const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '2026-data'),
      SCORES = {
        '1': 10,
        '2': 9,
        '3': 8,
        '4': 7,
        '5': 6,
        '6': 5,
        '7': 4,
        '8': 3,
        '9': 2,
        '10': 1
      };

const parseFile = async filePath => {
    const rawData = await fs.promises.readFile(filePath, 'utf8');
    const results = {};
    let drivingClass;
    for (const rawLine of rawData.split('\n')) {
        const line = rawLine.trim();
        const heading = line.match(/^([a-z][a-z0-9]*)\s+-\s+'.+'$/i);
        if (heading) {
            drivingClass = heading[1];
            results[drivingClass] ??= {};
            continue;
        }

        // The row's class code is optional and can differ from the section heading.
        const entry = line.match(/^(\d+)T?\s+(?:[a-z][a-z0-9]*\s+)?\d+\s+(.+)$/i);
        if (!drivingClass || !entry || !/\b\d{2,}\.\d{3}\b/.test(entry[2]))
            continue;

        const [, place, details] = entry;
        // These exports flatten the columns. The year marks the end of the
        // driver's name where present. The yearless rows use two-word names.
        const year = details.match(/\s+(?:\d{4}|\d{2}\?\?)\s+/);
        const driver = year ? details.slice(0, year.index) : details.split(/\s+/, 2).join(' ');
        results[drivingClass][driver] = SCORES[place] || 0;
    }
    return results;
};

const readData = async dataDir => {
    const results = {};
    const files = await fs.promises.readdir(dataDir, { withFileTypes: true });
    files.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    for (const file of files) {
        if (file.isFile() && /^event-\d+\.txt$/i.test(file.name)) {
            results[path.parse(file.name).name] = await parseFile(path.join(dataDir, file.name));
        }
    }
    return results;
};

const combineResults = results => {
    let toReturn = {};
    for (let event of Object.keys(results)) {
        const eventData = results[event];
        for (let driverClass of Object.keys(eventData)) {
            if (!toReturn[driverClass])
                toReturn[driverClass] = {};
            for (let driver of Object.keys(eventData[driverClass])) {
                if (!toReturn[driverClass][driver])
                    toReturn[driverClass][driver] = [eventData[driverClass][driver]];
                else
                    toReturn[driverClass][driver].push(eventData[driverClass][driver]);
            }
        }
    }
    return toReturn;
};

const dropLowest = (results, keep = 4) => {
    for (let i of Object.keys(results)) {
        const peopleByClass = results[i];
        for (let name of Object.keys(peopleByClass)) {
            peopleByClass[name].sort((a, b) => b - a);
            peopleByClass[name] = peopleByClass[name].filter((a, i) => !!a && i < keep);
        }
    }
    return results;
};

const mapResults = results => {
    let toReturn = {}
    for (let i of Object.keys(results)) {
        const peopleByClass = results[i];
        toReturn[i] = [];
        for (let name of Object.keys(peopleByClass)) {
            toReturn[i].push({
                name,
                scores: peopleByClass[name],
                total: peopleByClass[name].reduce((a, b) => a+b, 0)
            });
        }
        toReturn[i].sort((a, b) => b.total - a.total);
    }
    return toReturn;
}

const exportToCsv = async results => {
    let data = [];
    for (let className of Object.keys(results)) {
        data.push(`Class: ${className}`);
        for (let i in results[className]) {
            let record = results[className][i];
            data.push([
                `${(parseInt(i) + 1)}${i < 3 ? 'T' : ''}`, record.name, record.total, ...record.scores
            ].join(','));
        }
        data.push('');
    }
    console.log(data);
    await fs.promises.writeFile('output.csv', data.join("\n"));
};

const main = async () => {
    let allData = await readData(DATA_DIR);
    let classResults = combineResults(allData);
    classResults = dropLowest(classResults);
    classResults = mapResults(classResults);
    console.log(classResults);

    await exportToCsv(classResults);
};

main().then(() => {
    console.log('Done');
    process.exit(0);
}, err => {
    console.error(err);
    process.exit(1);
})
