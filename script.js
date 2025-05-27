
const t9 = {
    '2': 'ABC', '3': 'DEF', '4': 'GHI',
    '5': 'JKL', '6': 'MNO', '7': 'PQRS',
    '8': 'TUV', '9': 'WXYZ'
};

const charToCode = {};
for (let key in t9) {
    t9[key].split('').forEach((char, i) => {
        charToCode[char] = key + '.' + (i + 1);
    });
}

charToCode['.'] = '1.1';
charToCode[','] = '1.2';
charToCode['?'] = '1.3';
charToCode['!'] = '1.4';
charToCode[' '] = '0.0';

const codeToChar = {};
for (let key in charToCode) {
    codeToChar[charToCode[key]] = key;
}

function codificar() {
    const input = document.getElementById("inputText").value.toUpperCase();
    let resultado = "0";
    for (let i = 0; i < input.length; i++) {
        const char = input[i];
        resultado += charToCode[char] || '';
    }
    resultado += "0";
    document.getElementById("outputText").value = resultado;
}

function decodificar() {
    const input = document.getElementById("inputText").value;
    let code = input.replace(/^0|0$/g, ''); // remove os 0s no início e fim
    let resultado = "";
    let i = 0;
    while (i < code.length) {
        if (code[i+1] === '.' && i+2 < code.length) {
            const parte = code.slice(i, i+3);
            resultado += codeToChar[parte] || '';
            i += 3;
        } else {
            i++;
        }
    }
    document.getElementById("outputText").value = resultado;
}
