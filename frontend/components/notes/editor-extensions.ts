import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color, FontSize } from "@tiptap/extension-text-style";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
export const editorExtensions = () => [
 StarterKit.configure({heading:{levels:[1,2,3]},link:{openOnClick:false,autolink:false,protocols:["http","https","mailto"],HTMLAttributes:{target:"_blank",rel:"noopener noreferrer"}}}),
 TextStyle, Color, FontSize, TaskList, TaskItem.configure({nested:true}),
];
