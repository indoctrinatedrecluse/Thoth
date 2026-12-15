export interface StackSnippetDef {
    readonly stack: string;
    readonly prefix: string;
    readonly label: string;
    readonly languageIds: string[];
    readonly description: string;
    readonly body: string;
}

export const STACK_SNIPPETS: StackSnippetDef[] = [
    // --- Java Backend & Templating ---
    {
        stack: 'Spring Boot',
        prefix: 'sbrest',
        label: 'Spring Boot @RestController',
        languageIds: ['java'],
        description: 'Spring Boot REST Controller with GET/POST endpoints',
        body: [
            '@RestController',
            '@RequestMapping("/api/${1:items}")',
            'public class ${2:Item}Controller {',
            '    @GetMapping',
            '    public List<${2:Item}> findAll() {',
            '        return List.of();',
            '    }',
            '',
            '    @PostMapping',
            '    public ResponseEntity<${2:Item}> create(@RequestBody ${2:Item} body) {',
            '        return ResponseEntity.status(HttpStatus.CREATED).body(body);',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'Spring Boot',
        prefix: 'sbservice',
        label: 'Spring Boot @Service',
        languageIds: ['java'],
        description: 'Spring Boot Service with constructor injection',
        body: [
            '@Service',
            'public class ${1:Item}Service {',
            '    private final ${1:Item}Repository repository;',
            '',
            '    public ${1:Item}Service(${1:Item}Repository repository) {',
            '        this.repository = repository;',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'Spring Boot',
        prefix: 'sbentity',
        label: 'Spring Data JPA @Entity & Repository',
        languageIds: ['java'],
        description: 'JPA Entity class with @Id and @GeneratedValue',
        body: [
            '@Entity',
            '@Table(name = "${1:items}")',
            'public class ${2:Item} {',
            '    @Id',
            '    @GeneratedValue(strategy = GenerationType.IDENTITY)',
            '    private Long id;',
            '',
            '    private String name;',
            '}'
        ].join('\n')
    },
    {
        stack: 'Spring Boot',
        prefix: 'sbapp',
        label: 'Spring Boot Main Application',
        languageIds: ['java'],
        description: '@SpringBootApplication entry point',
        body: [
            '@SpringBootApplication',
            'public class ${1:Application} {',
            '    public static void main(String[] args) {',
            '        SpringApplication.run(${1:Application}.class, args);',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'Jakarta EE / JAX-RS',
        prefix: 'jaxrs',
        label: 'JAX-RS @Path Resource',
        languageIds: ['java'],
        description: 'Jakarta RESTful Web Services @Path resource',
        body: [
            '@Path("/${1:resource}")',
            '@Produces(MediaType.APPLICATION_JSON)',
            '@Consumes(MediaType.APPLICATION_JSON)',
            'public class ${2:Sample}Resource {',
            '    @GET',
            '    public Response list() {',
            '        return Response.ok().build();',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'Quarkus / Micronaut',
        prefix: 'qresource',
        label: 'Quarkus / Micronaut @Controller',
        languageIds: ['java'],
        description: 'Quarkus/Micronaut reactive endpoint',
        body: [
            '@ApplicationScoped',
            '@Path("/${1:hello}")',
            'public class ${2:Greeting}Resource {',
            '    @GET',
            '    @Produces(MediaType.TEXT_PLAIN)',
            '    public String hello() {',
            '        return "Hello from Thoth IDE";',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'JSP / Thymeleaf',
        prefix: 'theach',
        label: 'Thymeleaf th:each Loop',
        languageIds: ['html', 'jsp'],
        description: 'Thymeleaf iteration block',
        body: '<tr th:each="item : ${${1:items}}">\n    <td th:text="${item.${2:name}}">Value</td>\n</tr>'
    },
    {
        stack: 'Maven / Gradle',
        prefix: 'mvndep',
        label: 'Maven <dependency>',
        languageIds: ['xml'],
        description: 'Maven POM dependency block',
        body: '<dependency>\n    <groupId>${1:org.springframework.boot}</groupId>\n    <artifactId>${2:spring-boot-starter-web}</artifactId>\n    <version>${3:3.4.0}</version>\n</dependency>'
    },
    {
        stack: 'Maven / Gradle',
        prefix: 'gradledep',
        label: 'Gradle implementation dependency',
        languageIds: ['groovy', 'kotlin'],
        description: 'Gradle implementation dependency',
        body: 'implementation("${1:org.springframework.boot:spring-boot-starter-web:3.4.0}")'
    },

    // --- JS / TS Frontend Stacks ---
    {
        stack: 'React',
        prefix: 'rfc',
        label: 'React Functional Component',
        languageIds: ['typescriptreact', 'javascriptreact'],
        description: 'React typed functional component with props',
        body: [
            'import React from \'react\';',
            '',
            'export interface ${1:Component}Props {',
            '    title: string;',
            '}',
            '',
            'export function ${1:Component}({ title }: ${1:Component}Props) {',
            '    return <section><h2>{title}</h2></section>;',
            '}'
        ].join('\n')
    },
    {
        stack: 'React',
        prefix: 'rus',
        label: 'React useState + useEffect',
        languageIds: ['typescriptreact', 'javascriptreact', 'typescript', 'javascript'],
        description: 'React state and effect hook pair',
        body: [
            'const [${1:data}, set${1:Data}] = React.useState<${2:string} | null>(null);',
            'React.useEffect(() => {',
            '    ${3:// fetch or subscribe}',
            '}, []);'
        ].join('\n')
    },
    {
        stack: 'Next.js',
        prefix: 'nextroute',
        label: 'Next.js App Router API Handler',
        languageIds: ['typescript', 'javascript'],
        description: 'Next.js route.ts GET & POST handlers',
        body: [
            'import { NextResponse } from \'next/server\';',
            '',
            'export async function GET() {',
            '    return NextResponse.json({ ok: true });',
            '}',
            '',
            'export async function POST(req: Request) {',
            '    const body = await req.json();',
            '    return NextResponse.json({ received: body }, { status: 201 });',
            '}'
        ].join('\n')
    },
    {
        stack: 'Vue 3',
        prefix: 'vue3',
        label: 'Vue 3 <script setup> SFC',
        languageIds: ['vue', 'html'],
        description: 'Vue 3 Composition API Single File Component',
        body: [
            '<script setup lang="ts">',
            'import { ref } from \'vue\';',
            'const count = ref(0);',
            '</script>',
            '',
            '<template>',
            '    <button @click="count++">Count: {{ count }}</button>',
            '</template>'
        ].join('\n')
    },
    {
        stack: 'Angular',
        prefix: 'ngcomp',
        label: 'Angular Standalone @Component',
        languageIds: ['typescript'],
        description: 'Angular standalone component with signal',
        body: [
            'import { Component, signal } from \'@angular/core\';',
            '',
            '@Component({',
            '    selector: \'app-${1:widget}\',',
            '    standalone: true,',
            '    template: `<h3>{{ title() }}</h3>`',
            '})',
            'export class ${2:Widget}Component {',
            '    readonly title = signal(\'${3:Thoth Widget}\');',
            '}'
        ].join('\n')
    },
    {
        stack: 'Svelte',
        prefix: 'svelte5',
        label: 'Svelte 5 Runes Component',
        languageIds: ['svelte', 'html'],
        description: 'Svelte component with $state rune',
        body: [
            '<script lang="ts">',
            '    let count = $state(0);',
            '</script>',
            '',
            '<button onclick={() => count++}>Clicks: {count}</button>'
        ].join('\n')
    },

    // --- JS / TS Backend & Data Stacks ---
    {
        stack: 'Express / Fastify',
        prefix: 'exprouter',
        label: 'Express Router Endpoint',
        languageIds: ['typescript', 'javascript'],
        description: 'Express Router with typed Request/Response',
        body: [
            'import { Router } from \'express\';',
            '',
            'export const ${1:api}Router = Router();',
            '${1:api}Router.get(\'/${2:items}\', async (_req, res) => {',
            '    res.json({ items: [] });',
            '});'
        ].join('\n')
    },
    {
        stack: 'NestJS',
        prefix: 'nestctrl',
        label: 'NestJS @Controller & @Injectable',
        languageIds: ['typescript'],
        description: 'NestJS REST controller with DI service',
        body: [
            '@Controller(\'${1:items}\')',
            'export class ${2:Items}Controller {',
            '    constructor(private readonly service: ${2:Items}Service) {}',
            '',
            '    @Get()',
            '    findAll() {',
            '        return this.service.findAll();',
            '    }',
            '}'
        ].join('\n')
    },
    {
        stack: 'Prisma',
        prefix: 'prismamodel',
        label: 'Prisma Model Definition',
        languageIds: ['prisma'],
        description: 'Prisma schema model with id and timestamps',
        body: [
            'model ${1:User} {',
            '    id        Int      @id @default(autoincrement())',
            '    email     String   @unique',
            '    createdAt DateTime @default(now())',
            '}'
        ].join('\n')
    },
    {
        stack: 'GraphQL',
        prefix: 'gqltype',
        label: 'GraphQL Type & Query',
        languageIds: ['graphql'],
        description: 'GraphQL schema type and Query field',
        body: [
            'type ${1:Item} {',
            '    id: ID!',
            '    name: String!',
            '}',
            '',
            'type Query {',
            '    ${2:items}: [${1:Item}!]!',
            '}'
        ].join('\n')
    }
];
