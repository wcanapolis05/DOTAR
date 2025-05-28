
const keypad = {
    '1': ['.', ',', '?', '!'],
    '2': ['a', 'b', 'c'],
    '3': ['d', 'e', 'f'],
    '4': ['g', 'h', 'i'],
    '5': ['j', 'k', 'l'],
    '6': ['m', 'n', 'o'],
    '7': ['p', 'q', 'r', 's'],
    '8': ['t', 'u', 'v'],
    '9': ['w', 'x', 'y', 'z'],
    '0': [' ']
};

function encodeChar(char) {
    for (let key in keypad) {
        const index = keypad[key].indexOf(char);
        if (index !== -1) {
            return key + '.' + (index + 1);
        }
    }
    return '';
}

function encode() {
    const input = document.getElementById('inputText').value.toLowerCase();
    let encoded = '0';
    for (let char of input) {
        encoded += encodeChar(char);
    }
    encoded += '0';
    document.getElementById('outputText').value = encoded;
}
