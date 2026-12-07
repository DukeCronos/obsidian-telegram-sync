import fs from "fs";

const mainPath = "main.js";

fs.readFile(mainPath, "utf8", function (err, data) {
	if (err) {
		return console.log(err);
	}
	let result = data
		.replace(/require\("punycode\/"\)/g, 'require("punycode")')
		.replace(/require\('punycode\/'\)/g, "require('punycode')")
		.replace(/require\("string_decoder\/"\)/g, 'require("string_decoder")')
		.replace(/require\('string_decoder\/'\)/g, "require('string_decoder')");

	fs.writeFile(mainPath, result, "utf8", function (err) {
		if (err) return console.log(err);
		console.log("post-build patches applied successfully.");
	});
});
